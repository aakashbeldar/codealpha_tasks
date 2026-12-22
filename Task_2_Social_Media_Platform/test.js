"use strict";
const assert=require("node:assert/strict");
const {spawn}=require("node:child_process");
const fs=require("node:fs"), os=require("node:os"), path=require("node:path");
const dir=fs.mkdtempSync(path.join(os.tmpdir(),"circles-test-"));
const port=process.env.TEST_PORT||3391,base="http://127.0.0.1:"+port;
let child;
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function start(){
  child=spawn(process.execPath,["server.js"],{cwd:__dirname,env:{...process.env,DATA_DIR:dir,PORT:String(port)},stdio:["ignore","pipe","pipe"]});
  let logs="";child.stdout.on("data",s=>logs+=s);child.stderr.on("data",s=>logs+=s);
  for(let i=0;i<100;i++){if(child.exitCode!==null)throw Error(logs);try{if((await fetch(base+"/api/me")).ok)return;}catch{}await wait(100)}
  throw Error("Server did not start: "+logs);
}
async function stop(){
  if(child&&child.exitCode===null){const exited=new Promise(r=>child.once("exit",r));child.kill();await exited;}child=null;
}
function client(){
  let cookie="";
  return async (url,method="GET",body,expected=200)=>{
    const r=await fetch(base+"/api"+url,{method,headers:{"Content-Type":"application/json",cookie},...(body===undefined?{}:{body:JSON.stringify(body)})});
    const newCookie=r.headers.get("set-cookie");if(newCookie)cookie=newCookie.split(";")[0];
    const data=await r.json();assert.equal(r.status,expected,JSON.stringify(data));return data;
  };
}
const log=message=>console.log("PASS "+message);
(async()=>{
  try{
    await start();
    assert.equal((await fetch(base)).status,200);
    assert.equal((await fetch(base+"/app.js")).status,200);log("HTML, CSS/JS server running");
    const a=client(),b=client(),anon=client();
    assert.equal((await anon("/me")).user,null);
    await anon("/posts","GET",undefined,401);
    const A=(await a("/register","POST",{name:"Test Alpha",username:"test_alpha",email:"alpha@example.test",password:"Test1234!"},201)).user;
    const B=(await b("/register","POST",{name:"Test Beta",username:"test_beta",email:"beta@example.test",password:"Test1234!"},201)).user;
    assert.equal((await a("/me")).user.id,A.id);
    await anon("/register","POST",{name:"Test Alpha",username:"test_alpha",email:"alpha@example.test",password:"Test1234!"},409);
    log("registration, duplicate rejection, authenticated sessions");
    await a("/logout","POST");assert.equal((await a("/me")).user,null);
    await a("/login","POST",{login:"test_alpha",password:"wrong"},401);
    await a("/login","POST",{login:"test_alpha",password:"Test1234!"});
    log("logout and login; wrong password rejected");
    const img="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a+0sAAAAASUVORK5CYII=";
    const prof=(await a("/profile","PATCH",{name:"Alpha Edited",bio:"My bio",avatar:img})).user;
    assert.equal(prof.name,"Alpha Edited");assert.equal(prof.avatar,img);
    assert.ok((await b("/users?q=test_alpha")).some(u=>u.id===A.id));
    log("profile update, photo and user search");
    await a("/posts","POST",{body:"",image:"data:image/svg+xml;base64,abc"},400);
    const post=await a("/posts","POST",{body:"Hello from Test Alpha",image:img},201);
    assert.equal(post.user_id,A.id);assert.equal(post.image,img);
    assert.ok((await b("/posts")).some(p=>p.id===post.id));
    assert.ok(!(await b("/posts?feed=following")).some(p=>p.id===post.id));
    log("post creation, image upload, all vs following feed");
    await b("/users/"+A.id+"/follow","POST");
    assert.equal((await b("/users/"+A.id)).user.followers,1);
    assert.ok((await a("/users/"+A.id+"/followers")).some(u=>u.id===B.id));
    assert.ok((await b("/users/"+B.id+"/following")).some(u=>u.id===A.id));
    assert.ok(!(await b("/users/"+B.id+"/following"))[0].email);
    assert.ok((await b("/posts?feed=following")).some(p=>p.id===post.id));
    await b("/users/"+A.id+"/follow","POST");
    assert.equal((await b("/users/"+A.id)).user.followers,1);
    await b("/users/"+A.id+"/follow","DELETE");
    assert.equal((await b("/users/"+A.id)).user.followers,0);
    assert.deepEqual(await a("/users/"+A.id+"/followers"),[]);
    assert.deepEqual(await b("/users/"+B.id+"/following"),[]);
    assert.ok(!(await b("/posts?feed=following")).some(p=>p.id===post.id));
    log("follow, unfollow, counts and feed filtering");
    assert.equal((await b("/posts/"+post.id+"/like","POST")).likes,1);
    assert.equal((await b("/posts/"+post.id+"/like","POST")).likes,1);
    assert.equal((await b("/posts/"+post.id+"/like","DELETE")).likes,0);
    assert.equal((await b("/posts/"+post.id+"/like","POST")).likes,1);
    const comment=await b("/posts/"+post.id+"/comments","POST",{body:"Great post!"},201);
    assert.equal((await a("/posts/"+post.id+"/comments"))[0].id,comment.id);
    await b("/posts/"+post.id,"DELETE",undefined,403);
    log("like/unlike, comments, ownership protection");
    await stop();await start();
    assert.equal((await b("/me")).user.id,B.id);
    const after=(await b("/posts")).find(p=>p.id===post.id);
    assert.equal(after.likes,1);assert.equal(after.comments,1);assert.equal(after.image,img);
    assert.equal((await a("/me")).user.bio,"My bio");
    log("SQLite persistence of sessions, profile, posts, comments and likes after restart");
    await a("/posts/"+post.id,"DELETE");
    assert.ok(!(await b("/posts")).some(p=>p.id===post.id));
    await b("/posts/"+post.id+"/comments","GET",undefined,404);log("delete post and cascade comments");
    console.log("\nALL TESTS PASSED");
  }finally{await stop();fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
