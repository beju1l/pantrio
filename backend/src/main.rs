include!("base.rs");
use axum::response::{
    Html,
    sse::{Event, KeepAlive, Sse},
};
use futures_util::stream;
use serde::Deserialize;
use std::time::Duration;
mod integrations;
mod planner;
async fn collection(
    State(db): State<PgPool>,
    Path(kind): Path<String>,
    h: HeaderMap,
) -> R<Json<Vec<V>>> {
    let (hid, _) = household(&db, &h).await?;
    let rows=sqlx::query_scalar("select jsonb_build_object('key',key,'v',version,'value',data) from records where hid=$1 and kind=$2 and data is not null").bind(hid).bind(kind).fetch_all(&db).await?;
    Ok(Json(rows))
}

async fn household(db: &PgPool, h: &HeaderMap) -> R<(String, String)> {
    let u = user(db, h).await?;
    let hid = sqlx::query_scalar("select hid from household_members where uid=$1")
        .bind(&u)
        .fetch_one(db)
        .await?;
    Ok((hid, u))
}
// The private deployment accepts traffic only through Caddy, which sets X-Real-IP.
fn limit_auth(headers: &HeaderMap) -> R<()> {
    use std::{
        collections::HashMap,
        net::IpAddr,
        sync::{LazyLock, Mutex},
        time::Instant,
    };
    static ATTEMPTS: LazyLock<Mutex<HashMap<IpAddr, (Instant, u32)>>> =
        LazyLock::new(|| Mutex::new(HashMap::new()));
    let ip = headers
        .get("x-real-ip")
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.parse().ok())
        .ok_or_else(denied)?;
    let mut attempts = ATTEMPTS.lock().map_err(|_| denied())?;
    attempts.retain(|_, (start, _)| start.elapsed() < Duration::from_secs(60));
    let limited = || {
        Error(
            StatusCode::TOO_MANY_REQUESTS,
            "Bitte eine Minute warten.".into(),
        )
    };
    if attempts.len() >= 4096 && !attempts.contains_key(&ip) {
        return Err(limited());
    }
    let (_, count) = attempts.entry(ip).or_insert_with(|| (Instant::now(), 0));
    if *count >= 12 {
        return Err(limited());
    }
    *count += 1;
    Ok(())
}
async fn auth(
    State(db): State<PgPool>,
    Path(action): Path<String>,
    h: HeaderMap,
    Json(v): Json<V>,
) -> R<Response> {
    if private_site() && matches!(action.as_str(), "login" | "register") {
        limit_auth(&h)?;
    }
    let mail = s(&v, "email").to_lowercase();
    let pw = s(&v, "password");
    match action.as_str() {
        "register" => {
            if private_site() && s(&v, "invite").is_empty() {
                return Err(denied());
            }
            if !mail.contains('@') || s(&v, "name").is_empty() {
                return Err(bad("Bitte Namen und E-Mail angeben."));
            }
            let uid = id();
            let mut tx = db.begin().await?;
            let hid = if s(&v, "invite").is_empty() {
                let key = id();
                sqlx::query("insert into households(id,name) values($1,$2)")
                    .bind(&key)
                    .bind(s(&v, "home"))
                    .execute(&mut *tx)
                    .await?;
                key
            } else {
                sqlx::query_scalar(
                    "delete from invitations where code=$1 and expires>now() returning hid",
                )
                .bind(digest(s(&v, "invite")))
                .fetch_one(&mut *tx)
                .await?
            };
            let hash = password(pw, None).await?;
            sqlx::query("insert into users values($1,$2,$3,$4)")
                .bind(&uid)
                .bind(mail)
                .bind(s(&v, "name"))
                .bind(hash)
                .execute(&mut *tx)
                .await?;
            sqlx::query("insert into household_members values($1,$2)")
                .bind(&uid)
                .bind(hid)
                .execute(&mut *tx)
                .await?;
            sqlx::query("update households set revision=revision+1 where id=(select hid from household_members where uid=$1)").bind(&uid).execute(&mut *tx).await?;
            tx.commit().await?;
            session(&db, &uid).await
        }
        "login" => {
            let row = sqlx::query("select id,hash from users where email=$1")
                .bind(mail)
                .fetch_optional(&db)
                .await?
                .ok_or(bad("Anmeldung fehlgeschlagen."))?;
            password(pw, Some(row.get("hash"))).await?;
            session(&db, row.get("id")).await
        }
        "logout" => {
            sqlx::query("delete from sessions where token=$1")
                .bind(digest(cookie(&h, session_key())))
                .execute(&db)
                .await?;
            Ok(with_cookie(V::Null, session_key(), String::new(), 0))
        }
        "invite" => {
            let (hid, _) = household(&db, &h).await?;
            let key = id();
            sqlx::query("insert into invitations(code,hid) values($1,$2)")
                .bind(digest(&key))
                .bind(hid)
                .execute(&db)
                .await?;
            Ok(Json(key).into_response())
        }
        _ => Err(denied()),
    }
}
async fn snapshot(State(db): State<PgPool>, h: HeaderMap) -> R<Json<V>> {
    let (hid, u) = household(&db, &h).await?;
    let data:V=sqlx::query_scalar("select jsonb_build_object('home',name,'hid',id,'rev',revision,'uid',$2::text,
'members',(select jsonb_object_agg(uid,users.name) from users join household_members on users.id=uid where hid=$1),
'rows',coalesce((select jsonb_agg(jsonb_build_object('kind',kind,'key',key,'v',version,'value',data)) from records where hid=$1),'[]'::jsonb),
'shares',coalesce((select jsonb_object_agg(rid,token) from recipe_shares where hid=$1),'{}'::jsonb))
from households where id=$1").bind(hid).bind(u).fetch_one(&db).await?;
    Ok(Json(data))
}
#[derive(Deserialize)]
struct Change {
    kind: String,
    key: String,
    v: i64,
    value: V,
}
#[derive(Deserialize)]
struct Batch {
    hid: String,
    op: String,
    changes: Vec<Change>,
}
fn valid(c: &Change) -> bool {
    matches!(
        c.kind.as_str(),
        "inventory"
            | "recipes"
            | "favorites"
            | "meal_entries"
            | "shopping_items"
            | "cooking_history"
            | "settings"
            | "ingredient_aliases"
    ) && !c.key.is_empty()
        && c.key.len() < 300
        && !matches!(c.key.as_str(), "__proto__" | "constructor" | "prototype")
        && (c.value.is_null() || c.value.is_object())
}
async fn update(
    State(db): State<PgPool>,
    Path(section): Path<String>,
    h: HeaderMap,
    Json(v): Json<Batch>,
) -> R<Json<bool>> {
    let (hid, _) = household(&db, &h).await?;
    if v.hid != hid
        || v.changes.is_empty()
        || v.changes.len() > 600
        || v.op.len() != 36
        || !v.changes.iter().all(valid)
        || section != v.changes[0].kind
    {
        return Err(denied());
    }
    let mut tx = db.begin().await?;
    sqlx::query("select id from households where id=$1 for update")
        .bind(&hid)
        .fetch_one(&mut *tx)
        .await?;
    if sqlx::query("insert into operations values($1,$2) on conflict do nothing")
        .bind(&hid)
        .bind(v.op)
        .execute(&mut *tx)
        .await?
        .rows_affected()
        == 0
    {
        return Ok(Json(true));
    }
    for c in v.changes {
        let prev = sqlx::query_scalar::<_, i64>(
            "select version from records where hid=$1 and kind=$2 and key=$3",
        )
        .bind(&hid)
        .bind(&c.kind)
        .bind(&c.key)
        .fetch_optional(&mut *tx)
        .await?
        .unwrap_or(0);
        if prev != c.v {
            return Err(Error(StatusCode::CONFLICT, c.key));
        }
        sqlx::query("insert into records values($1,$2,$3,$4,$5) on conflict(hid,kind,key) do update set data=excluded.data,version=excluded.version")
.bind(&hid).bind(&c.kind).bind(&c.key).bind(prev+1).bind((!c.value.is_null()).then_some(c.value)).execute(&mut *tx).await?;
        if c.kind == "recipes" {
            sqlx::query("delete from recipe_shares where hid=$1 and rid=$2")
                .bind(&hid)
                .bind(c.key)
                .execute(&mut *tx)
                .await?;
        }
    }
    sqlx::query("update households set revision=revision+1 where id=$1")
        .bind(hid)
        .execute(&mut *tx)
        .await?;
    tx.commit().await?;
    Ok(Json(true))
}
async fn events(State(db): State<PgPool>, h: HeaderMap) -> R<Response> {
    let (hid, _) = household(&db, &h).await?;
    let stream = stream::unfold((db, h, hid, -1i64), |(db, h, hid, last)| async move {
        loop {
            let rev=sqlx::query_scalar::<_,i64>("select revision from households join household_members on hid=id join sessions using(uid) where token=$1 and expires>now() and id=$2")
.bind(digest(cookie(&h,session_key()))).bind(&hid).fetch_one(&db).await.ok()?;
            if rev != last {
                return Some((
                    Ok::<_, std::convert::Infallible>(Event::default().data(rev.to_string())),
                    (db, h, hid, rev),
                ));
            }
            tokio::time::sleep(Duration::from_secs(2)).await;
        }
    });
    Ok(Sse::new(stream)
        .keep_alive(KeepAlive::default())
        .into_response())
}
#[tokio::main]
async fn main() {
    let db = PgPool::connect(&std::env::var("DATABASE_URL").expect("DATABASE_URL"))
        .await
        .unwrap();
    sqlx::migrate!().run(&db).await.unwrap();
    let app = Router::new()
        .route("/api/v1/auth/{action}", post(auth))
        .route("/api/v1/household", get(snapshot))
        .route("/api/v1/events", get(events))
        .route("/api/v1/recommendations", post(planner::recommend))
        .route("/api/v1/{section}", get(collection).post(update))
        .route("/api/v1/lookup/{kind}", post(integrations::lookup))
        .route("/api/v1/share/{rid}", post(integrations::share))
        .route("/r/{token}", get(integrations::page))
        .layer(DefaultBodyLimit::max(4 * 1024 * 1024))
        .fallback_service(
            ServeDir::new("frontend/dist").fallback(ServeFile::new("frontend/dist/index.html")),
        )
        .layer(axum::middleware::map_response(async |mut r: Response| {
            for (k, v) in [
                ("cache-control", "no-store"),
                ("referrer-policy", "no-referrer"),
                ("x-content-type-options", "nosniff"),
                ("x-frame-options", "DENY"),
            ] {
                r.headers_mut().insert(k, v.parse().unwrap());
            }
            r
        }))
        .with_state(db);
    let addr = std::env::var("BIND").unwrap_or("127.0.0.1:8788".into());
    let tcp = tokio::net::TcpListener::bind(&addr).await.unwrap();
    println!("Pantrio http://{addr}");
    axum::serve(tcp, app).await.unwrap()
}
