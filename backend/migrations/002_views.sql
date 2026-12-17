-- Read models over the versioned items. Each recipe and each shopping line
-- changes atomically with its nested ingredient quantities.
create view inventory as select hid,key,data->>'name' as name,data->>'place' as location,data->>'cat' as category,(data->>'status')::int as status,data->>'expires' as expires,data->>'reminder' as reminder from records where kind='inventory' and data is not null;
create view products as select hid,key,data->>'code' as barcode,data->>'photo' as photo,data->>'source' as source from records where kind='inventory' and data is not null;
create view ingredient_aliases as select hid,key,data->>'target' as target from records where kind='ingredient_aliases' and data is not null;
create view recipes as select hid,key,data as recipe from records where kind='recipes' and data is not null;
create view recipe_ingredients as select hid,key as recipe_id,ingredient from recipes cross join lateral jsonb_array_elements(recipe->'ingredients') as ingredient;
create view ingredients as select hid,key from inventory union select hid,lower(ingredient->>'name') from recipe_ingredients;
create view favorites as select hid,key as recipe_id from records where kind='favorites' and data is not null;
create view meal_entries as select hid,key as day,data->>'id' as meal,data->>'portions' as portions, coalesce(data->>'locked','false') as locked from records where kind='meal_entries' and data is not null;
create view meal_plans as select hid,date_trunc('week',day::timestamp)::date as monday,jsonb_object_agg(day,meal) as meals from meal_entries group by 1,2;
create view shopping_lists as select id as hid,data as selected_week from households left join records on hid=id and kind='settings' and key='basket';
create view shopping_items as select hid,key,data as item from records where kind='shopping_items' and data is not null;
create view cooking_history as select hid,key,data->>'uid' as uid,data->>'id' as recipe_id,data->>'at' as cooked_at from records where kind='cooking_history' and data is not null;
