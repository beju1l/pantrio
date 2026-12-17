use super::*;
use std::collections::HashSet;
#[derive(Deserialize)]
pub struct Choice {
    id: String,
    ingredients: Vec<String>,
    minutes: u32,
}
#[derive(Deserialize)]
pub struct Request {
    candidates: Vec<Choice>,
    earlier: String,
    start: String,
    today: String,
    soon: String,
    preferred: u32,
}
fn score(
    present: usize,
    count: usize,
    due: bool,
    favorite: bool,
    novel: bool,
    minutes: u32,
    preferred: u32,
) -> f64 {
    40.0 * present as f64 / count.max(1) as f64
        + (if due { 20.0 } else { 0.0 })
        + (if favorite { 15.0 } else { 0.0 })
        + (if novel { 15.0 } else { 0.0 })
        + 10.0 * (preferred as f64 / minutes.max(1) as f64).min(1.0)
}
pub async fn recommend(
    State(db): State<PgPool>,
    h: HeaderMap,
    Json(q): Json<Request>,
) -> R<Json<Vec<String>>> {
    let (hid, _) = household(&db, &h).await?;
    let rows=sqlx::query_as::<_,(String,String,V)>("select kind,key,data from records where hid=$1 and data is not null and kind in ('inventory','favorites','meal_entries')").bind(hid).fetch_all(&db).await?;
    let (mut stock, mut due, mut fav, mut recent) = (
        HashSet::new(),
        HashSet::new(),
        HashSet::new(),
        HashSet::new(),
    );
    for (kind, k, v) in rows {
        match kind.as_str() {
            "inventory" if v["status"] != 2 => {
                let d = s(&v, "expires");
                if d >= q.today.as_str() && d <= q.soon.as_str() {
                    due.insert(k.clone());
                }
                stock.insert(k);
            }
            "favorites" => {
                fav.insert(k);
            }
            "meal_entries" if k >= q.earlier && k < q.start => {
                recent.insert(s(&v, "id").to_owned());
            }
            _ => {}
        }
    }
    let mut ranking: Vec<_> = q
        .candidates
        .into_iter()
        .map(|r| {
            let value = score(
                r.ingredients.iter().filter(|x| stock.contains(*x)).count(),
                r.ingredients.len(),
                r.ingredients.iter().any(|x| due.contains(x)),
                fav.contains(&r.id),
                !recent.contains(&r.id),
                r.minutes,
                q.preferred,
            );
            (r.id, value)
        })
        .collect();
    ranking.sort_by(|a, b| b.1.total_cmp(&a.1));
    Ok(Json(ranking.into_iter().map(|r| r.0).collect()))
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn weights() {
        assert_eq!(score(2, 2, true, true, true, 20, 25), 100.);
        assert_eq!(score(1, 2, false, true, false, 50, 25), 40.);
    }
}
