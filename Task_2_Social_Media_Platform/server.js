"use strict";
const express = require("express");
const { DatabaseSync } = require("node:sqlite");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const app = express();
const PORT = Number(process.env.PORT || 3001);
const DATA = process.env.DATA_DIR || path.join(__dirname, "data");
fs.mkdirSync(DATA, { recursive: true });
const db = new DatabaseSync(path.join(DATA, "circles.sqlite"));
db.exec(`
  PRAGMA foreign_keys=ON;
  PRAGMA journal_mode=WAL;
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY, name TEXT NOT NULL, username TEXT NOT NULL UNIQUE,
    email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL,
    bio TEXT NOT NULL DEFAULT '', avatar TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS posts (
    id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    body TEXT NOT NULL DEFAULT '', image TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS comments (
    id INTEGER PRIMARY KEY, post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    body TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS likes (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    PRIMARY KEY(user_id,post_id)
  );
  CREATE TABLE IF NOT EXISTS follows (
    follower_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    following_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    PRIMARY KEY(follower_id,following_id), CHECK (follower_id<>following_id)
  );
  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS posts_user ON posts(user_id);
  CREATE INDEX IF NOT EXISTS comments_post ON comments(post_id);
  CREATE INDEX IF NOT EXISTS follows_following ON follows(following_id);
`);
const get = (sql, ...args) => db.prepare(sql).get(...args);
const all = (sql, ...args) => db.prepare(sql).all(...args);
const run = (sql, ...args) => db.prepare(sql).run(...args);
const sha = v => crypto.createHash("sha256").update(v).digest("hex");
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  return salt + ":" + crypto.scryptSync(password, salt, 64).toString("hex");
}
function verify(password, value) {
  const [salt, hash] = value.split(":");
  return crypto.timingSafeEqual(crypto.scryptSync(password, salt, 64), Buffer.from(hash,"hex"));
}
if (!get("SELECT id FROM users LIMIT 1")) {
  const demo = [
    ["Demo Member","demo","demo@circles.test","A space for good conversations and fresh ideas.","Demo1234!"],
    ["Maya Sharma","maya","maya@circles.test","Design, books and small everyday moments.",crypto.randomBytes(24).toString("hex")],
    ["Arjun Mehta","arjun","arjun@circles.test","Learning to code, one project at a time.",crypto.randomBytes(24).toString("hex")],
    ["Neha Verma","neha","neha@circles.test","Curious about places, people and photography.",crypto.randomBytes(24).toString("hex")]
  ];
  db.exec("BEGIN");
  try {
    for (const [name,username,email,bio,pwd] of demo) run("INSERT INTO users(name,username,email,bio,password_hash) VALUES(?,?,?,?,?)",name,username,email,bio,hashPassword(pwd));
    run("INSERT INTO posts(user_id,body) VALUES(?,?)",2,"Taking a little time today to read, sketch and reset. What are you working on this week?");
    run("INSERT INTO posts(user_id,body) VALUES(?,?)",3,"Just finished my first full-stack project! Building something yourself is the best way to learn.");
    run("INSERT INTO posts(user_id,body) VALUES(?,?)",4,"A reminder to notice the little things: a good conversation, a quiet morning, a new idea.");
    run("INSERT INTO comments(post_id,user_id,body) VALUES(?,?,?)",2,2,"Congratulations, Arjun! Keep building.");
    run("INSERT INTO likes(user_id,post_id) VALUES(?,?)",2,2);
    db.exec("COMMIT");
  } catch(e) { db.exec("ROLLBACK"); throw e; }
}
app.disable("x-powered-by");
app.use((req,res,next)=>{
  res.setHeader("X-Content-Type-Options","nosniff");
  res.setHeader("Referrer-Policy","same-origin");
  res.setHeader("Content-Security-Policy","default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
  if (req.path.startsWith("/api/")) res.setHeader("Cache-Control","no-store");
  if (!["GET","HEAD","OPTIONS"].includes(req.method) && req.headers.origin) {
    try { if (new URL(req.headers.origin).host !== req.headers.host) return res.status(403).json({error:"Request origin not allowed."}); }
    catch { return res.status(403).json({error:"Invalid request origin."}); }
  }
  next();
});
app.use(express.json({limit:"4mb"}));

function sessionToken(req) {
  return (req.headers.cookie || "").split(";").map(x=>x.trim()).find(x=>x.startsWith("circles_session="))?.slice(16) || "";
}
function startSession(req,res,id) {
  const old=sessionToken(req);
  if(old) run("DELETE FROM sessions WHERE token_hash=?",sha(old));
  const token=crypto.randomBytes(32).toString("hex");
  const expires=Date.now()+7*24*3600*1000;
  run("DELETE FROM sessions WHERE expires_at<?",Date.now());
  run("INSERT INTO sessions VALUES(?,?,?)",sha(token),id,expires);
  res.cookie("circles_session",token,{httpOnly:true,sameSite:"strict",secure:false,maxAge:7*24*3600*1000,path:"/"});
}
app.use((req,res,next)=>{
  const token=sessionToken(req);
  req.user = token && /^[a-f0-9]{64}$/.test(token) ? get("SELECT u.id,u.name,u.username,u.email,u.bio,u.avatar FROM sessions s JOIN users u ON u.id=s.user_id WHERE token_hash=? AND expires_at>?",sha(token),Date.now()) : null;
  next();
});
const requireAuth=(req,res,next)=>req.user?next():res.status(401).json({error:"Please sign in first."});
const str=v=>typeof v==="string"?v.trim():"";
const validId=v=>Number.isSafeInteger(Number(v))&&Number(v)>0?Number(v):0;
const error=(res,msg,code=400)=>res.status(code).json({error:msg});
function validImage(value) {
  if(value==="")return true;
  if(typeof value!=="string" || value.length>2800000)return false;
  const m=value.match(/^data:image\/(jpeg|png|webp|gif);base64,([A-Za-z0-9+/]+={0,2})$/);
  if(!m)return false;
  const b=Buffer.from(m[2],"base64");
  return (m[1]==="jpeg" && b[0]===255&&b[1]===216&&b[2]===255) ||
    (m[1]==="png"&&b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) ||
    (m[1]==="webp"&&b.toString("ascii",0,4)==="RIFF"&&b.toString("ascii",8,12)==="WEBP") ||
    (m[1]==="gif"&&["GIF87a","GIF89a"].includes(b.toString("ascii",0,6)));
}
const byUser=(userId,viewer)=>get(`SELECT u.id,u.name,u.username,u.bio,u.avatar,u.created_at,
  (SELECT count(*) FROM follows WHERE following_id=u.id) AS followers,
  (SELECT count(*) FROM follows WHERE follower_id=u.id) AS following,
  (SELECT count(*) FROM posts WHERE user_id=u.id) AS posts,
  EXISTS(SELECT 1 FROM follows WHERE follower_id=? AND following_id=u.id) AS is_following
  FROM users u WHERE u.id=?`,viewer,userId);
const postsSQL=`SELECT p.*,u.name,u.username,u.avatar,
  (SELECT count(*) FROM likes WHERE post_id=p.id) AS likes,
  (SELECT count(*) FROM comments WHERE post_id=p.id) AS comments,
  EXISTS(SELECT 1 FROM likes WHERE post_id=p.id AND user_id=?) AS liked
  FROM posts p JOIN users u ON u.id=p.user_id`;

app.get("/api/me",(req,res)=>res.json({user:req.user?byUser(req.user.id,req.user.id):null}));
app.post("/api/register",(req,res)=>{
  const name=str(req.body.name),username=str(req.body.username).toLowerCase(),email=str(req.body.email).toLowerCase(),password=req.body.password;
  if(name.length<2||name.length>50)return error(res,"Name must be 2–50 characters.");
  if(!/^[a-z0-9_]{3,24}$/.test(username))return error(res,"Username: 3–24 letters, numbers or underscores.");
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>120)return error(res,"Enter a valid email.");
  if(typeof password!=="string"||password.length<8||password.length>128)return error(res,"Password must be 8–128 characters.");
  if(get("SELECT id FROM users WHERE email=? OR username=?",email,username))return error(res,"That email or username is already registered.",409);
  const id=Number(run("INSERT INTO users(name,username,email,password_hash) VALUES(?,?,?,?)",name,username,email,hashPassword(password)).lastInsertRowid);
  startSession(req,res,id);res.status(201).json({user:byUser(id,id)});
});
app.post("/api/login",(req,res)=>{
  const login=str(req.body.login).toLowerCase(),password=req.body.password;
  if(typeof password!=="string"||password.length>128)return error(res,"Invalid login or password.",401);
  const user=get("SELECT * FROM users WHERE email=? OR username=?",login,login);
  if(!user||!verify(password,user.password_hash))return error(res,"Invalid login or password.",401);
  startSession(req,res,user.id);res.json({user:byUser(user.id,user.id)});
});
app.post("/api/logout",(req,res)=>{
  const token=sessionToken(req);if(token)run("DELETE FROM sessions WHERE token_hash=?",sha(token));
  res.clearCookie("circles_session",{path:"/"}).json({ok:true});
});
app.get("/api/users",requireAuth,(req,res)=>{
  const q=str(req.query.q).slice(0,60);
  const users=all("SELECT id FROM users WHERE id<>? AND (name LIKE ? OR username LIKE ?) ORDER BY name LIMIT 40",req.user.id,"%"+q+"%","%"+q+"%");
  res.json(users.map(x=>byUser(x.id,req.user.id)));
});
app.get("/api/users/:id/:relationship(followers|following)",requireAuth,(req,res)=>{
  const id=validId(req.params.id);
  if(!get("SELECT id FROM users WHERE id=?",id))return error(res,"Profile not found.",404);
  const query=req.params.relationship==="followers"
    ? "SELECT u.id,u.name,u.username,u.avatar FROM follows f JOIN users u ON u.id=f.follower_id WHERE f.following_id=? ORDER BY u.name COLLATE NOCASE,u.id"
    : "SELECT u.id,u.name,u.username,u.avatar FROM follows f JOIN users u ON u.id=f.following_id WHERE f.follower_id=? ORDER BY u.name COLLATE NOCASE,u.id";
  res.json(all(query,id));
});
app.get("/api/users/:id",requireAuth,(req,res)=>{
  const id=validId(req.params.id),user=byUser(id,req.user.id);
  if(!user)return error(res,"Profile not found.",404);
  const posts=all(postsSQL+" WHERE p.user_id=? ORDER BY p.id DESC LIMIT 50",req.user.id,id);
  res.json({user,posts});
});
app.patch("/api/profile",requireAuth,(req,res)=>{
  const name=str(req.body.name),bio=str(req.body.bio);
  const avatar=req.body.avatar===undefined?req.user.avatar:req.body.avatar;
  if(name.length<2||name.length>50||bio.length>200)return error(res,"Name: 2–50 characters; bio: up to 200 characters.");
  if(!validImage(avatar))return error(res,"Choose a valid JPG, PNG, GIF or WebP up to 2 MB.");
  run("UPDATE users SET name=?,bio=?,avatar=? WHERE id=?",name,bio,avatar,req.user.id);
  res.json({user:byUser(req.user.id,req.user.id)});
});
app.post("/api/users/:id/follow",requireAuth,(req,res)=>{
  const id=validId(req.params.id);
  if(id===req.user.id)return error(res,"You cannot follow yourself.");
  if(!get("SELECT id FROM users WHERE id=?",id))return error(res,"Profile not found.",404);
  run("INSERT OR IGNORE INTO follows(follower_id,following_id) VALUES(?,?)",req.user.id,id);
  res.json({user:byUser(id,req.user.id)});
});
app.delete("/api/users/:id/follow",requireAuth,(req,res)=>{
  const id=validId(req.params.id);
  if(!get("SELECT id FROM users WHERE id=?",id))return error(res,"Profile not found.",404);
  run("DELETE FROM follows WHERE follower_id=? AND following_id=?",req.user.id,id);
  res.json({user:byUser(id,req.user.id)});
});
app.get("/api/posts",requireAuth,(req,res)=>{
  const following=req.query.feed==="following";
  const filter=following?" WHERE (p.user_id=? OR EXISTS(SELECT 1 FROM follows f WHERE f.follower_id=? AND f.following_id=p.user_id))":"";
  res.json(all(postsSQL+filter+" ORDER BY p.id DESC LIMIT 50",...(following?[req.user.id,req.user.id,req.user.id]:[req.user.id])));
});
app.post("/api/posts",requireAuth,(req,res)=>{
  const body=str(req.body.body),image=req.body.image||"";
  if(body.length>1000||(!body&&!image))return error(res,"Write a post or add a photo (up to 1,000 characters).");
  if(!validImage(image))return error(res,"Choose a valid JPG, PNG, GIF or WebP up to 2 MB.");
  const id=Number(run("INSERT INTO posts(user_id,body,image) VALUES(?,?,?)",req.user.id,body,image).lastInsertRowid);
  res.status(201).json(get(postsSQL+" WHERE p.id=?",req.user.id,id));
});
app.delete("/api/posts/:id",requireAuth,(req,res)=>{
  const id=validId(req.params.id),post=get("SELECT user_id FROM posts WHERE id=?",id);
  if(!post)return error(res,"Post not found.",404);
  if(post.user_id!==req.user.id)return error(res,"You can only delete your own posts.",403);
  run("DELETE FROM posts WHERE id=?",id);res.json({ok:true});
});
app.post("/api/posts/:id/like",requireAuth,(req,res)=>{
  const id=validId(req.params.id);
  if(!get("SELECT id FROM posts WHERE id=?",id))return error(res,"Post not found.",404);
  run("INSERT OR IGNORE INTO likes(user_id,post_id) VALUES(?,?)",req.user.id,id);
  res.json({liked:true,likes:get("SELECT count(*) AS count FROM likes WHERE post_id=?",id).count});
});
app.delete("/api/posts/:id/like",requireAuth,(req,res)=>{
  const id=validId(req.params.id);
  if(!get("SELECT id FROM posts WHERE id=?",id))return error(res,"Post not found.",404);
  run("DELETE FROM likes WHERE user_id=? AND post_id=?",req.user.id,id);
  res.json({liked:false,likes:get("SELECT count(*) AS count FROM likes WHERE post_id=?",id).count});
});
app.get("/api/posts/:id/comments",requireAuth,(req,res)=>{
  const id=validId(req.params.id);
  if(!get("SELECT id FROM posts WHERE id=?",id))return error(res,"Post not found.",404);
  res.json(all("SELECT c.*,u.name,u.username,u.avatar FROM comments c JOIN users u ON c.user_id=u.id WHERE c.post_id=? ORDER BY c.id LIMIT 100",id));
});
app.post("/api/posts/:id/comments",requireAuth,(req,res)=>{
  const id=validId(req.params.id),body=str(req.body.body);
  if(!get("SELECT id FROM posts WHERE id=?",id))return error(res,"Post not found.",404);
  if(!body||body.length>500)return error(res,"Write a comment of up to 500 characters.");
  const commentId=Number(run("INSERT INTO comments(post_id,user_id,body) VALUES(?,?,?)",id,req.user.id,body).lastInsertRowid);
  res.status(201).json(get("SELECT c.*,u.name,u.username,u.avatar FROM comments c JOIN users u ON c.user_id=u.id WHERE c.id=?",commentId));
});
app.use("/api",(req,res)=>error(res,"Endpoint not found.",404));
app.use(express.static(path.join(__dirname,"public")));
app.use((err,req,res,next)=>{
  if(err.type==="entity.too.large")return error(res,"Image or request is too large.",413);
  if(err.type==="entity.parse.failed")return error(res,"Invalid request.");
  console.error(err);return error(res,"Something went wrong. Please try again.",500);
});
app.listen(PORT,"127.0.0.1",()=>{
  const address="http://127.0.0.1:"+PORT;
  console.log("Circles running at "+address);
  if(process.argv.includes("--open")&&process.platform==="win32"){
    const opener=require("node:child_process").spawn("cmd.exe",["/c","start","",address],{windowsHide:true,stdio:"ignore",detached:true});
    opener.on("error",()=>console.log("Open your browser manually at "+address));
    opener.unref();
  }
});
