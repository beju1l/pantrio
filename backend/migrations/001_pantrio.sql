create table households(id text primary key,name text not null,revision bigint not null default 0);
create table users(id text primary key,email text unique not null,name text not null,hash text not null);
create table household_members(uid text primary key references users, hid text references households not null);
create table sessions(token text primary key,uid text references users, expires timestamptz default now()+interval '14 days');
create table invitations(code text primary key,hid text references households,expires timestamptz default now()+interval '7 days');
-- A revisioned document per item. Null documents retain their version after deletion.
create table records(hid text references households,kind text, key text, version bigint not null, data jsonb, primary key(hid,kind,key));
create table operations(hid text references households,op text,primary key(hid,op));
create table recipe_shares(hid text references households,rid text,token text unique not null,recipe jsonb not null,primary key(hid,rid));
