use argon2::{
    Argon2, PasswordHash, PasswordHasher, PasswordVerifier,
    password_hash::{SaltString, rand_core::OsRng},
};
use axum::{
    Json, Router,
    extract::{DefaultBodyLimit, Path, State},
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::{get, post},
};

use serde_json::{Value as V, json};
use sha2::{Digest, Sha256};
use sqlx::{PgPool, Row};

use tower_http::services::{ServeDir, ServeFile};

type R<T> = Result<T, Error>;
#[derive(Debug)]
struct Error(StatusCode, String);
impl IntoResponse for Error {
    fn into_response(self) -> Response {
        (self.0, self.1).into_response()
    }
}
fn bad(msg: &str) -> Error {
    Error(StatusCode::BAD_REQUEST, msg.into())
}
fn denied() -> Error {
    Error(
        StatusCode::FORBIDDEN,
        "Kein Zugriff oder Link abgelaufen.".into(),
    )
}
impl From<sqlx::Error> for Error {
    fn from(e: sqlx::Error) -> Self {
        if matches!(e, sqlx::Error::RowNotFound) {
            return denied();
        }
        if e.as_database_error()
            .is_some_and(|x| x.is_unique_violation())
        {
            return bad("Eintrag existiert bereits.");
        }
        eprintln!("{e}");
        bad("Datenbankfehler")
    }
}
impl From<std::io::Error> for Error {
    fn from(e: std::io::Error) -> Self {
        eprintln!("{e}");
        bad("Dateifehler")
    }
}
fn id() -> String {
    uuid::Uuid::new_v4().simple().to_string()
}
fn digest(s: &str) -> String {
    format!("{:x}", Sha256::digest(s.as_bytes()))
}
fn cookie<'a>(h: &'a HeaderMap, key: &str) -> &'a str {
    h.get("cookie")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("")
        .split(';')
        .filter_map(|s| s.trim().split_once('='))
        .find(|p| p.0 == key)
        .map(|p| p.1)
        .unwrap_or("")
}
fn private_site() -> bool {
    std::env::var("PANTRIO_PRIVATE").as_deref() == Ok("1")
}
fn session_key() -> &'static str {
    if private_site() { "__Host-pan_session" } else { "pan_session" }
}
fn with_cookie(v: V, key: &str, value: String, age: i32) -> Response {
    (
        [(
            "set-cookie",
            format!("{key}={value}; HttpOnly; Path=/; SameSite=Lax; Max-Age={age}{}", if private_site() { "; Secure" } else { "" }),
        )],
        Json(v),
    )
        .into_response()
}
fn s<'a>(v: &'a V, k: &str) -> &'a str {
    v[k].as_str().unwrap_or("").trim()
}
fn yes(v: &V, k: &str) -> bool {
    v[k] == true
}
fn list<'a>(v: &'a V, k: &str) -> &'a [V] {
    v[k].as_array().map(Vec::as_slice).unwrap_or_default()
}
async fn password(p: &str, hash: Option<String>) -> R<String> {
    let p = p.to_owned();
    tokio::task::spawn_blocking(move || {
        let a = Argon2::default();
        if let Some(h) = hash {
            a.verify_password(p.as_bytes(), &PasswordHash::new(&h).map_err(|_| denied())?)
                .map_err(|_| bad("Anmeldung fehlgeschlagen."))?;
            Ok(h)
        } else {
            if p.len() < 8 {
                return Err(bad("Mindestens 8 Zeichen nötig."));
            }
            Ok(
                a.hash_password(p.as_bytes(), &SaltString::generate(&mut OsRng))
                    .map_err(|_| denied())?
                    .to_string(),
            )
        }
    })
    .await
    .map_err(|_| denied())?
}
async fn user(db: &PgPool, h: &HeaderMap) -> R<String> {
    Ok(
        sqlx::query_scalar("select uid from sessions where token=$1 and expires>now()")
            .bind(digest(cookie(h, session_key())))
            .fetch_one(db)
            .await?,
    )
}
async fn session(db: &PgPool, u: &str) -> R<Response> {
    let t = id();
    sqlx::query("insert into sessions(token,uid) values($1,$2)")
        .bind(digest(&t))
        .bind(u)
        .execute(db)
        .await?;
    Ok(with_cookie(json!(true), session_key(), t, 1209600))
}
