use super::*;
pub async fn lookup(
    State(db): State<PgPool>,
    Path(kind): Path<String>,
    h: HeaderMap,
    Json(v): Json<V>,
) -> R<Json<V>> {
    household(&db, &h).await?;
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(8))
        .user_agent("Pantrio/0.1 (https://github.com/beju1l/pantrio)")
        .build()
        .map_err(|_| denied())?;
    let q = s(&v, "q");
    if q.is_empty() || q.len() > 120 {
        return Err(bad("Suchbegriff prüfen."));
    }
    let req=match kind.as_str(){
"product" if (8..=14).contains(&q.len())&&q.bytes().all(|c|c.is_ascii_digit())=>client.get(format!("https://world.openfoodfacts.org/api/v3/product/{q}.json?fields=product_name,product_name_de,image_small_url,brands")),
"meal" if private_site() && std::env::var("MEALDB_KEY").unwrap_or_default().is_empty() => return Err(bad("TheMealDB ist auf dem Server noch nicht eingerichtet.")),
"meal"=>client.get(format!("https://www.themealdb.com/api/json/v1/{}/search.php",std::env::var("MEALDB_KEY").unwrap_or("1".into()))).query(&[("s",q)]),
_=>return Err(bad("Barcode oder Suchbegriff prüfen."))};
    let fail = |_: reqwest::Error| bad("Keine externen Daten verfügbar. Manuell ergänzen.");
    Ok(Json(
        req.send().await.map_err(fail)?.json().await.map_err(fail)?,
    ))
}
fn projection(v: &V) -> V {
    let ingredients: Vec<String> = list(v, "ingredients")
        .iter()
        .map(|x| format!("{} {} {}", x["qty"], s(x, "unit"), s(x, "name")))
        .collect();
    let steps: Vec<_> = list(v, "steps").iter().filter_map(V::as_str).collect();
    json!({"@context":"https://schema.org","@type":"Recipe","author":{"@type":"Organization","name":"Pantrio"},"name":s(v,"title"),"recipeYield":format!("{} Portionen",v["portions"].as_u64().unwrap_or(2)),"totalTime":format!("PT{}M",v["minutes"].as_u64().unwrap_or(30)),"recipeIngredient":ingredients,"recipeInstructions":steps})
}
pub async fn share(
    State(db): State<PgPool>,
    Path(rid): Path<String>,
    h: HeaderMap,
    Json(v): Json<V>,
) -> R<Json<V>> {
    let (hid, _) = household(&db, &h).await?;
    let mut tx = db.begin().await?;
    sqlx::query("update households set revision=revision+1 where id=$1")
        .bind(&hid)
        .execute(&mut *tx)
        .await?;
    sqlx::query("delete from recipe_shares where hid=$1 and rid=$2")
        .bind(&hid)
        .bind(&rid)
        .execute(&mut *tx)
        .await?;
    let mut token = V::Null;
    if yes(&v, "publish") {
        let recipe = &v["recipe"];
        if !yes(&v, "consent")
            || !s(recipe, "source").is_empty()
            || s(recipe, "title").is_empty()
            || list(recipe, "ingredients").is_empty()
        {
            return Err(denied());
        }
        token = json!(id());
        sqlx::query("insert into recipe_shares values($1,$2,$3,$4)")
            .bind(hid)
            .bind(rid)
            .bind(token.as_str())
            .bind(projection(recipe))
            .execute(&mut *tx)
            .await?;
    }
    tx.commit().await?;
    Ok(Json(token))
}
fn esc(s: &str) -> String {
    s.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
}
pub async fn page(State(db): State<PgPool>, Path(key): Path<String>) -> R<Html<String>> {
    let v: V = sqlx::query_scalar("select recipe from recipe_shares where token=$1")
        .bind(key)
        .fetch_one(&db)
        .await?;
    let title = esc(s(&v, "name"));
    let lines = |k| {
        list(&v, k)
            .iter()
            .filter_map(V::as_str)
            .map(|x| format!("<li>{}</li>", esc(x)))
            .collect::<String>()
    };
    Ok(Html(format!(
        r#"<!doctype html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>{title} · Pantrio</title><style>body{{margin:6vh auto;padding:24px;max-width:640px;background:#fcfaf2;color:#234737;font:18px/1.6 system-ui}}h1{{line-height:1.15}}a{{color:inherit}}</style><script type="application/ld+json">{}</script><body>Pantrio · {}<h1>{title}</h1><ul>{}</ul><ol>{}</ol><h3>Zu Bring! hinzufügen</h3><div data-bring-import="" style="display:none"></div><script async src="https://platform.getbring.com/widgets/import.js"></script><a href="https://www.getbring.com">Bring! Einkaufsliste</a><p>Der Import benötigt eine öffentlich erreichbare Rezeptseite.</p></body></html>"#,
        v.to_string().replace('<', "\\u003c"),
        esc(s(&v, "recipeYield")),
        lines("recipeIngredient"),
        lines("recipeInstructions")
    )))
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn private_fields() {
        let r = projection(
            &json!({"title":"Test","email":"secret","stock":"secret","ingredients":[{"name":"Reis","qty":200,"unit":"g","note":"secret"}]}),
        );
        assert!(!r.to_string().contains("secret"));
        assert_eq!(r["recipeIngredient"][0], "200 g Reis")
    }
    #[test]
    fn namespaces() {
        assert!(!valid(&Change {
            kind: "users".into(),
            key: "test".into(),
            value: V::Null,
            v: 0
        }));
    }
}
