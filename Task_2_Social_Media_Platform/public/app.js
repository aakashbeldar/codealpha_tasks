"use strict";
const root=document.getElementById("root"),dialog=document.getElementById("profile-dialog");
let me=null,view="feed",feed="all",profileId=null,peopleQuery="",requestVersion=0,postImage="",avatarEdit="",toastTimer;
const opened=new Set();
const $=(selector,where=document)=>where.querySelector(selector);
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const safeImage=v=>typeof v==="string"&&/^data:image\/(jpeg|png|gif|webp);base64,[A-Za-z0-9+/=]+$/.test(v)?v:"";
const logo=()=>'<div class="logo"><span class="logo-mark" aria-hidden="true">C</span>circles</div>';
function avatar(u,size=""){
  const name=String(u.name||"Member"),initials=name.trim().split(/\s+/).slice(0,2).map(s=>s[0]).join("").toUpperCase();
  const img=safeImage(u.avatar);
  return '<span class="avatar '+size+' a'+(Number(u.id||0)%5)+'">'+(img?'<img src="'+esc(img)+'" alt="">':esc(initials))+'</span>';
}
function dateLabel(date){
  const d=new Date(String(date).replace(" ","T")+"Z");if(Number.isNaN(d.getTime()))return "";
  const minutes=Math.max(0,Math.floor((Date.now()-d.getTime())/60000));
  if(minutes<1)return "Just now";if(minutes<60)return minutes+"m ago";if(minutes<1440)return Math.floor(minutes/60)+"h ago";
  return d.toLocaleDateString(undefined,{month:"short",day:"numeric",year:d.getFullYear()===new Date().getFullYear()?undefined:"numeric"});
}
async function api(url,method="GET",body){
  const res=await fetch("/api"+url,{method,credentials:"same-origin",headers:{"Content-Type":"application/json"},...(body===undefined?{}:{body:JSON.stringify(body)})});
  const data=await res.json().catch(()=>({error:"Could not read the server response."}));
  if(!res.ok){if(res.status===401&&!["/login","/register"].includes(url)){me=null;renderAuth();}throw Error(data.error||"Request failed.");}
  return data;
}
function toast(message,error=false){
  const t=$("#toast");t.textContent=message;t.className="show"+(error?" error":"");clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.className="",2800);
}
function buttonBusy(btn,busy){if(btn)btn.disabled=busy;}
function renderAuth(register=false){
  root.innerHTML='<section class="auth"><div class="auth-intro">'+logo()+'<div><h1>Make room for <span>real connection.</span></h1><p>Share a moment, find your people and start a conversation.</p></div><div aria-hidden="true"></div><div class="abstract"></div></div><div class="auth-form-area"><div class="auth-box"><h2>'+(register?"Join Circles":"Welcome back")+'</h2><p class="muted">'+(register?"Create a profile and start sharing.":"Sign in to your community.")+'</p><form id="auth-form">'+(register?'<label>Full name<input name="name" maxlength="50" minlength="2" autocomplete="name" required placeholder="Your name"></label><label>Username<input name="username" pattern="[a-zA-Z0-9_]{3,24}" autocomplete="username" required placeholder="your_username"></label><label>Email<input name="email" type="email" autocomplete="email" required placeholder="you@example.com"></label>':'<label>Email or username<input name="login" autocomplete="username" required placeholder="Email or username"></label>')+'<label>Password<input name="password" type="password" minlength="8" maxlength="128" autocomplete="'+(register?"new-password":"current-password")+'" required placeholder="At least 8 characters"></label><div class="auth-error" id="auth-error" role="alert"></div><button class="primary" type="submit">'+(register?"Create account":"Sign in")+'</button></form><div class="switch">'+(register?"Already a member?":"New here?")+' <button class="text-button" data-action="'+(register?"auth-login":"auth-register")+'">'+(register?"Sign in":"Create an account")+'</button></div>'+(!register?'<div class="demo"><span><b>Try the demo</b><br><span class="muted">Explore with a sample account.</span></span><button class="secondary" data-action="demo">Use demo</button></div>':"")+'</div></div></section>';
  $("#auth-form").onsubmit=async e=>{
    e.preventDefault();const btn=e.target.querySelector("button");buttonBusy(btn,true);
    try{me=(await api(register?"/register":"/login","POST",Object.fromEntries(new FormData(e.target)))).user;view="feed";feed="all";opened.clear();await navigate("feed");toast(register?"Account created!":"Welcome back!");}
    catch(err){const el=$("#auth-error");if(el)el.textContent=err.message;}
    finally{buttonBusy(btn,false);}
  };
}
function navItem(key,label,symbol){return '<button class="nav-button '+(view===key?"active":"")+'" data-action="nav" data-view="'+key+'"><span class="nav-icon" aria-hidden="true">'+symbol+'</span>'+label+'</button>'}
function nav(){return navItem("feed","Home","⌂")+navItem("people","Discover","◎")+navItem("my-profile","My profile","♙")+navItem("logout","Sign out","↪")}
function shell(){
  root.innerHTML='<header class="topbar"><div class="topbar-inner"><button data-action="nav" data-view="feed" aria-label="Circles home">'+logo()+'</button><form class="top-search" id="search-form"><input type="search" name="q" placeholder="Search people…" aria-label="Search people" value="'+esc(peopleQuery)+'"><button type="submit" aria-label="Search">⌕</button></form><button class="top-account" data-action="nav" data-view="my-profile">'+avatar(me,"sm")+'<span class="account-text">'+esc(me.name)+'</span></button></div></header><div class="layout"><aside class="sidebar"><div class="side-profile"><div class="user-line">'+avatar(me)+'<div class="truncate"><div class="user-name truncate">'+esc(me.name)+'</div><div class="muted small truncate">@'+esc(me.username)+'</div></div></div></div><nav aria-label="Main navigation">'+nav()+'</nav></aside><section id="center" aria-live="polite"><div class="panel empty">Loading…</div></section><aside class="right-rail" id="right-rail"></aside></div><nav class="mobile-nav" aria-label="Mobile navigation">'+nav()+'</nav>';
  $("#search-form").onsubmit=e=>{e.preventDefault();peopleQuery=String(new FormData(e.target).get("q")||"").trim();navigate("people");};
}
function followButton(u){return '<button class="'+(u.is_following?"secondary":"primary")+'" data-action="follow" data-id="'+u.id+'" data-following="'+Number(u.is_following)+'">'+(u.is_following?"Following":"Follow")+'</button>'}
function profileLink(u,small=false){
  return '<button class="profile-link" data-action="profile" data-id="'+u.id+'">'+avatar(u,small?"sm":"")+'<div class="truncate"><div class="user-name truncate">'+esc(u.name)+'</div><div class="muted small truncate">@'+esc(u.username)+'</div></div></button>';
}
function person(u,withBio=false){
  return '<div class="person-row">'+profileLink(u)+'<div>'+followButton(u)+'</div></div>'+(withBio&&u.bio?'<p class="person-bio muted">'+esc(u.bio)+'</p>':"");
}
async function rightRail(version){
  const users=await api("/users");
  if(version!==requestVersion||!$("#right-rail"))return;
  const suggested=users.filter(x=>!x.is_following).slice(0,4);
  $("#right-rail").innerHTML='<section class="panel right-card"><h2>People to follow</h2>'+(suggested.length?suggested.map(x=>person(x)).join(""):'<p class="muted small">You are all caught up!</p>')+'<button class="text-button" data-action="nav" data-view="people">Discover people</button></section>';
}
function postCard(p){
  const u={id:p.user_id,name:p.name,username:p.username,avatar:p.avatar};
  return '<article class="panel post" id="post-'+p.id+'"><div class="post-head"><div class="user-line">'+profileLink(u)+'<span class="post-time">'+esc(dateLabel(p.created_at))+'</span></div>'+(p.user_id===me.id?'<button class="text-button danger small" data-action="delete" data-id="'+p.id+'">Delete</button>':"")+'</div>'+(p.body?'<p class="post-body">'+esc(p.body)+'</p>':"")+(safeImage(p.image)?'<img class="post-image" src="'+esc(p.image)+'" alt="Photo shared by '+esc(p.name)+'" loading="lazy">':"")+'<div class="post-actions"><button class="action '+(p.liked?"liked":"")+'" data-action="like" data-id="'+p.id+'" data-liked="'+Number(p.liked)+'" aria-pressed="'+Boolean(p.liked)+'"><span class="symbol">'+(p.liked?"♥":"♡")+'</span><span class="like-count">'+p.likes+'</span> Like</button><button class="action" data-action="comments" data-id="'+p.id+'" aria-expanded="'+opened.has(p.id)+'"><span class="symbol">▤</span><span class="comment-count">'+p.comments+'</span> Comment</button></div><div id="comments-'+p.id+'" '+(opened.has(p.id)?"":"hidden")+'></div></article>';
}
function postsHTML(posts){return posts.length?posts.map(postCard).join(""):'<div class="panel empty"><h3>No posts yet</h3><p>Start the conversation with a new post or follow more people.</p></div>';}
function composer(){return '<form class="panel composer" id="post-form"><div class="compose-top">'+avatar(me)+'<textarea name="body" id="post-body" maxlength="1000" placeholder="What’s on your mind, '+esc(me.name.split(" ")[0])+'?" aria-label="Write a post"></textarea></div><div class="image-preview" id="post-preview"></div><div class="compose-bottom"><label class="image-button" for="post-file"><span>▧</span> Add photo</label><input class="file-input" accept="image/jpeg,image/png,image/webp,image/gif" id="post-file" type="file"><span class="muted small" id="char-count">0 / 1000</span><button class="primary" type="submit">Post</button></div></form>'}
function wireComposer(){
  postImage="";
  $("#post-body").oninput=e=>$("#char-count").textContent=e.target.value.length+" / 1000";
  $("#post-file").onchange=async e=>{
    try{if(e.target.files[0]){postImage=await readImage(e.target.files[0]);if($("#post-preview"))$("#post-preview").innerHTML='<img src="'+esc(postImage)+'" alt="Selected photo"><button class="preview-remove" type="button" data-action="remove-image" aria-label="Remove photo">×</button>';}}
    catch(err){toast(err.message,true);e.target.value="";}
  };
  $("#post-form").onsubmit=async e=>{
    e.preventDefault();const btn=e.target.querySelector("button[type=submit]");buttonBusy(btn,true);
    try{await api("/posts","POST",{body:$("#post-body").value,image:postImage});await navigate("feed");toast("Post shared.");}
    catch(err){toast(err.message,true);}
    finally{buttonBusy(btn,false);}
  };
}
async function readImage(file){
  if(!["image/jpeg","image/png","image/webp","image/gif"].includes(file.type)||file.size>2*1024*1024)throw Error("Choose a JPG, PNG, WebP or GIF under 2 MB.");
  return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=()=>reject(Error("Could not read the image."));reader.readAsDataURL(file);});
}
async function navigate(next, id=null){
  if(!me)return;
  view=next;profileId=id;const version=++requestVersion;
  shell();
  try{
    const center=$("#center");
    if(view==="feed"){
      const posts=await api("/posts?feed="+feed);
      if(version!==requestVersion)return;
      center.innerHTML='<header class="page-head"><div><h1>Your feed</h1><p>Catch up with your community.</p></div></header>'+composer()+'<div class="tabs"><button class="tab '+(feed==="all"?"active":"")+'" data-action="feed" data-feed="all">All posts</button><button class="tab '+(feed==="following"?"active":"")+'" data-action="feed" data-feed="following">Following</button></div><div id="feed-posts">'+postsHTML(posts)+'</div>';
      wireComposer();restoreComments(posts);
    }else if(view==="people"){
      const users=await api("/users?q="+encodeURIComponent(peopleQuery));
      if(version!==requestVersion)return;
      center.innerHTML='<header class="page-head"><div><h1>Discover people</h1><p>'+(peopleQuery?'Results for “'+esc(peopleQuery)+'”':'Find people to connect with.')+'</p></div>'+(peopleQuery?'<button class="secondary" data-action="clear-search">Clear</button>':"")+'</header><div class="panel people-list">'+(users.length?users.map(u=>'<div class="people-item">'+person(u)+'</div>').join(""):'<div class="empty">No matching users found.</div>')+'</div>';
    }else{
      const target=view==="my-profile"?me.id:id;
      const result=await api("/users/"+target);
      if(version!==requestVersion)return;
      const u=result.user;
      center.innerHTML='<section class="panel profile-card"><div class="profile-cover"></div><div class="profile-main"><div class="user-line">'+avatar(u,"lg")+(u.id===me.id?'<button class="secondary" data-action="edit-profile">Edit profile</button>':followButton(u))+'</div><h1>'+esc(u.name)+'</h1><p class="muted">@'+esc(u.username)+'</p>'+(u.bio?'<p class="bio">'+esc(u.bio)+'</p>':"")+'<div class="stats"><span><b>'+u.posts+'</b> Posts</span><button class="connection-count" data-action="connections" data-id="'+u.id+'" data-kind="followers"><b>'+u.followers+'</b> Followers</button><button class="connection-count" data-action="connections" data-id="'+u.id+'" data-kind="following"><b>'+u.following+'</b> Following</button></div></div></section><div class="page-head"><h1>Posts</h1></div>'+postsHTML(result.posts);
      restoreComments(result.posts);
    }
    rightRail(version).catch(e=>{if(version===requestVersion)toast(e.message,true);});
  }catch(err){if(version===requestVersion&&$("#center"))$("#center").innerHTML='<div class="panel empty"><h3>Could not load this page</h3><p>'+esc(err.message)+'</p><button class="secondary" data-action="nav" data-view="feed">Back to feed</button></div>';}
}
function restoreComments(posts){posts.filter(p=>opened.has(p.id)).forEach(p=>loadComments(p.id).catch(e=>toast(e.message,true)));}
async function loadComments(id){
  const wrap=$("#comments-"+id);if(!wrap)return;
  const data=await api("/posts/"+id+"/comments");
  if(!wrap.isConnected||!opened.has(id))return;
  wrap.hidden=false;
  wrap.innerHTML='<div class="comments-wrap">'+(data.length?data.map(c=>'<div class="comment">'+avatar({id:c.user_id,name:c.name,avatar:c.avatar},"sm")+'<div class="comment-body"><b>'+esc(c.name)+'</b> <span class="small muted">'+esc(dateLabel(c.created_at))+'</span><div>'+esc(c.body)+'</div></div></div>').join(""):'<p class="muted small">Be the first to comment.</p>')+'<form class="comment-form" data-comment-form="'+id+'"><input required maxlength="500" name="body" aria-label="Write a comment" placeholder="Write a comment…"><button class="secondary" type="submit">Send</button></form></div>';
  wrap.querySelector("form").onsubmit=async e=>{
    e.preventDefault();const btn=e.target.querySelector("button");buttonBusy(btn,true);
    try{await api("/posts/"+id+"/comments","POST",{body:new FormData(e.target).get("body")});const count=$("#post-"+id+" .comment-count");if(count)count.textContent=Number(count.textContent)+1;await loadComments(id);toast("Comment added.");}
    catch(err){toast(err.message,true);}
    finally{buttonBusy(btn,false);}
  };
}
async function showConnections(id,kind){
  if(!["followers","following"].includes(kind))return;
  dialog.innerHTML='<div class="dialog-heading"><h2 id="connection-title">Connections</h2><button class="close-button" data-action="close-dialog" aria-label="Close">×</button></div><div class="connection-tabs" role="group" aria-label="Connections"><button class="tab '+(kind==="followers"?"active":"")+'" data-action="connections" data-id="'+id+'" data-kind="followers" aria-pressed="'+(kind==="followers")+'">Followers</button><button class="tab '+(kind==="following"?"active":"")+'" data-action="connections" data-id="'+id+'" data-kind="following" aria-pressed="'+(kind==="following")+'">Following</button></div><div class="connection-list" id="connection-list"><p class="muted" role="status">Loading…</p></div>';
  dialog.setAttribute("aria-labelledby","connection-title");
  if(!dialog.open)dialog.showModal();
  const list=$("#connection-list",dialog);
  try{
    const users=await api("/users/"+id+"/"+kind);
    if(!list.isConnected||!dialog.open)return;
    list.innerHTML=users.length?users.map(u=>'<div class="connection-person">'+profileLink(u)+'<button class="secondary small" data-action="profile" data-id="'+u.id+'">View profile</button></div>').join(""):'<div class="empty"><h3>'+ (kind==="followers"?"No followers yet":"Not following anyone yet") +'</h3></div>';
  }catch(err){
    if(list.isConnected&&dialog.open)list.innerHTML='<p class="muted">'+esc(err.message)+'</p>';
  }
}
function editProfile(){
  dialog.removeAttribute("aria-labelledby");
  avatarEdit=me.avatar||"";
  dialog.innerHTML='<div class="dialog-heading"><h2>Edit profile</h2><button class="close-button" data-action="close-dialog" aria-label="Close">×</button></div><form class="edit-form" id="edit-form"><div class="user-line"><div id="avatar-preview">'+avatar(me,"lg")+'</div><div class="edit-actions"><label class="secondary" for="avatar-file">Change photo</label><input class="file-input" id="avatar-file" type="file" accept="image/jpeg,image/png,image/webp,image/gif"><button type="button" class="text-button" data-action="remove-avatar">Remove</button></div></div><label>Name<input name="name" required minlength="2" maxlength="50" value="'+esc(me.name)+'"></label><label>Bio<textarea name="bio" maxlength="200" placeholder="Tell us a little about yourself">'+esc(me.bio)+'</textarea></label><div class="small muted">@'+esc(me.username)+'</div><button class="primary" type="submit">Save changes</button></form>';
  dialog.showModal();
  $("#avatar-file").onchange=async e=>{try{if(e.target.files[0]){avatarEdit=await readImage(e.target.files[0]);$("#avatar-preview").innerHTML=avatar({...me,avatar:avatarEdit},"lg");}}catch(err){toast(err.message,true);}};
  $("#edit-form").onsubmit=async e=>{e.preventDefault();const btn=e.target.querySelector("button[type=submit]");buttonBusy(btn,true);try{me=(await api("/profile","PATCH",{...Object.fromEntries(new FormData(e.target)),avatar:avatarEdit})).user;dialog.close();await navigate("my-profile");toast("Profile updated.");}catch(err){toast(err.message,true);}finally{buttonBusy(btn,false);}};
}
document.addEventListener("click",async e=>{
  const button=e.target.closest("button[data-action]");if(!button||button.disabled)return;
  const action=button.dataset.action,id=Number(button.dataset.id);
  try{
    if(action==="auth-register")renderAuth(true);
    else if(action==="auth-login")renderAuth(false);
    else if(action==="demo"){buttonBusy(button,true);me=(await api("/login","POST",{login:"demo",password:"Demo1234!"})).user;view="feed";await navigate("feed");}
    else if(action==="nav"){
      if(button.dataset.view==="logout"){await api("/logout","POST");me=null;opened.clear();peopleQuery="";requestVersion++;if(dialog.open)dialog.close();renderAuth();toast("Signed out.");}
      else{peopleQuery="";await navigate(button.dataset.view);}
    }
    else if(action==="profile"){if(dialog.open)dialog.close();await navigate(id===me.id?"my-profile":"profile",id);}
    else if(action==="connections")await showConnections(id,button.dataset.kind);
    else if(action==="feed"){feed=button.dataset.feed;await navigate("feed");}
    else if(action==="clear-search"){peopleQuery="";await navigate("people");}
    else if(action==="remove-image"){postImage="";$("#post-file").value="";$("#post-preview").innerHTML="";}
    else if(action==="like"){buttonBusy(button,true);const r=await api("/posts/"+id+"/like",button.dataset.liked==="1"?"DELETE":"POST");button.dataset.liked=Number(r.liked);button.classList.toggle("liked",r.liked);button.setAttribute("aria-pressed",String(r.liked));button.querySelector(".symbol").textContent=r.liked?"♥":"♡";button.querySelector(".like-count").textContent=r.likes;}
    else if(action==="comments"){const wrap=$("#comments-"+id);if(opened.has(id)){opened.delete(id);wrap.hidden=true;button.setAttribute("aria-expanded","false");}else{opened.add(id);button.setAttribute("aria-expanded","true");await loadComments(id);}}
    else if(action==="follow"){buttonBusy(button,true);await api("/users/"+id+"/follow",button.dataset.following==="1"?"DELETE":"POST");me=(await api("/me")).user;await navigate(view,profileId);toast(button.dataset.following==="1"?"Unfollowed.":"Following!");}
    else if(action==="delete"){if(confirm("Delete this post and its comments?")){await api("/posts/"+id,"DELETE");opened.delete(id);await navigate(view,profileId);toast("Post deleted.");}}
    else if(action==="edit-profile")editProfile();
    else if(action==="close-dialog")dialog.close();
    else if(action==="remove-avatar"){avatarEdit="";$("#avatar-file").value="";$("#avatar-preview").innerHTML=avatar({...me,avatar:""},"lg");}
  }catch(err){toast(err.message,true);}
  finally{buttonBusy(button,false);}
});
(async()=>{try{me=(await api("/me")).user;if(me)await navigate("feed");else renderAuth();}catch(err){root.innerHTML='<div class="panel empty"><h3>Could not connect</h3><p>Make sure the server is running, then refresh the page.</p></div>';}})();
