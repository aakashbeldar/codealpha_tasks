const $ = (s, root=document) => root.querySelector(s);
const $$ = (s, root=document) => [...root.querySelectorAll(s)];
let currentCategory = "All";
let currentUser = null;
let products = [];
let toastTimer;

async function api(url, options={}) {
  const res = await fetch(url, {
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Something went wrong.");
  return data;
}
function money(value) { return new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:0}).format(value); }
function escapeHtml(value="") { return String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
function notify(message) {
  const el=$("#toast"); el.textContent=message; el.classList.remove("hidden");
  clearTimeout(toastTimer); toastTimer=setTimeout(()=>el.classList.add("hidden"),2600);
}
function openModal(title, body, wide=false) {
  $("#modalRoot").innerHTML=`<div class="modal-backdrop"><section class="modal ${wide?"wide":""}"><button class="close-modal" aria-label="Close">×</button><h2>${title}</h2>${body}</section></div>`;
  $(".close-modal").onclick=closeModal;
  $(".modal-backdrop").addEventListener("click",e=>{if(e.target.classList.contains("modal-backdrop"))closeModal();});
}
function closeModal(){ $("#modalRoot").innerHTML=""; }
async function loadProducts() {
  const q=$("#searchInput").value.trim();
  products=await api(`/api/products?q=${encodeURIComponent(q)}&category=${encodeURIComponent(currentCategory)}`);
  $("#productCount").textContent=`${products.length} products`;
  $("#productGrid").innerHTML=products.length?products.map(p=>`
    <article class="product-card">
      <div class="product-image" data-product="${p.id}" role="button" tabindex="0"><img src="${escapeHtml(p.image)}" alt="${escapeHtml(p.name)}" loading="lazy" onerror="this.src='https://placehold.co/600x450/e9eee4/36583d?text=ShopEase'"><span class="category-tag">${escapeHtml(p.category)}</span></div>
      <div class="product-info"><h3>${escapeHtml(p.name)}</h3><p>${escapeHtml(p.description)}</p><div class="product-bottom"><span class="price">${money(p.price)}</span><button class="add-button" data-add="${p.id}">+ Add to cart</button></div></div>
    </article>`).join(""):`<div class="empty-state"><b>No products found</b>Try another search or category.</div>`;
}
async function refreshCartCount(){
  if(!currentUser){$("#cartCount").textContent="0";return;}
  try{const cart=await api("/api/cart");$("#cartCount").textContent=cart.reduce((n,x)=>n+x.quantity,0);}catch{$("#cartCount").textContent="0";}
}
async function refreshUser(){
  const data=await api("/api/auth/me");currentUser=data.user;
  $("#accountButton").textContent=currentUser?"Account":"Login";
  $("#ordersNav").classList.toggle("hidden",!currentUser);
  await refreshCartCount();
}
function authModal(mode="login"){
  const register=mode==="register";
  openModal(register?"Create your account":"Welcome back",`
    <form id="authForm">
      ${register?`<div class="field"><label>Full name</label><input name="name" required minlength="2" placeholder="Your name"></div>`:""}
      <div class="field"><label>Email address</label><input name="email" type="email" required placeholder="you@example.com"></div>
      <div class="field"><label>Password</label><input name="password" type="password" required minlength="6" placeholder="At least 6 characters"></div>
      <div id="authError"></div><button class="full-button">${register?"Create account":"Login"}</button>
    </form>
    <p class="switch-auth">${register?"Already have an account?":"New to ShopEase?"} <button class="text-button" id="switchAuth">${register?"Login":"Create account"}</button></p>`);
  $("#switchAuth").onclick=()=>authModal(register?"login":"register");
  $("#authForm").onsubmit=async e=>{
    e.preventDefault();const body=Object.fromEntries(new FormData(e.target));
    try{await api(`/api/auth/${register?"register":"login"}`,{method:"POST",body:JSON.stringify(body)});closeModal();await refreshUser();notify(register?"Account created successfully":"Welcome back!");}
    catch(err){$("#authError").innerHTML=`<div class="notice error">${escapeHtml(err.message)}</div>`;}
  };
}
async function addToCart(id){
  if(!currentUser)return authModal();
  try{await api("/api/cart",{method:"POST",body:JSON.stringify({productId:Number(id),quantity:1})});await refreshCartCount();notify("Added to your cart.");}
  catch(e){notify(e.message);}
}
async function showProduct(id){
  const p=await api(`/api/products/${id}`);
  openModal("Product details",`<div class="product-detail"><img src="${escapeHtml(p.image)}" alt="${escapeHtml(p.name)}"><div><span class="category-tag">${escapeHtml(p.category)}</span><h2>${escapeHtml(p.name)}</h2><strong class="price">${money(p.price)}</strong><p>${escapeHtml(p.description)}</p><div class="stock-note">${p.stock} in stock</div><br><button class="full-button" id="detailAdd" ${p.stock<1?"disabled":""}>Add to cart</button></div></div>`,true);
  $("#detailAdd").onclick=()=>{closeModal();addToCart(p.id);};
}
async function showCart(){
  if(!currentUser)return authModal();
  const cart=await api("/api/cart");
  const total=cart.reduce((s,x)=>s+x.subtotal,0);
  openModal("Your shopping cart",cart.length?`
    <div>${cart.map(x=>`<div class="cart-row"><img src="${escapeHtml(x.image)}" alt=""><div><h3>${escapeHtml(x.name)}</h3><small>${money(x.price)} each</small><div class="qty-controls"><button data-qty="${x.id}" data-change="-1">−</button><b>${x.quantity}</b><button data-qty="${x.id}" data-change="1">+</button><button class="remove-button" data-remove="${x.id}">Remove</button></div></div><b>${money(x.subtotal)}</b></div>`).join("")}</div>
    <div class="summary-line"><span>Total</span><span>${money(total)}</span></div><button class="full-button" id="checkoutButton">Proceed to checkout</button>`:`<div class="empty-state"><b>Your cart is empty</b>Add something you love to get started.</div>`);
  $$("[data-qty]").forEach(btn=>btn.onclick=async()=>{
    const item=cart.find(x=>x.id===Number(btn.dataset.qty));const qty=item.quantity+Number(btn.dataset.change);
    try{if(qty<1)await api(`/api/cart/${item.id}`,{method:"DELETE"});else await api(`/api/cart/${item.id}`,{method:"PATCH",body:JSON.stringify({quantity:qty})});await refreshCartCount();showCart();}
    catch(e){notify(e.message);}
  });
  $$("[data-remove]").forEach(btn=>btn.onclick=async()=>{await api(`/api/cart/${btn.dataset.remove}`,{method:"DELETE"});await refreshCartCount();showCart();});
  if($("#checkoutButton"))$("#checkoutButton").onclick=()=>checkoutForm();
}
function checkoutForm(){
  openModal("Delivery & payment",`
    <form id="checkoutForm">
      <div class="form-grid">
        <div class="field"><label>Full name</label><input name="fullName" required value="${escapeHtml(currentUser?.name||"")}"></div>
        <div class="field"><label>Mobile number</label><input name="phone" required inputmode="numeric" maxlength="10" pattern="[6-9][0-9]{9}" placeholder="10-digit mobile number"></div>
        <div class="field full"><label>Address</label><textarea name="address" required placeholder="House no., street, area"></textarea></div>
        <div class="field"><label>PIN code</label><input id="pincode" name="pincode" required inputmode="numeric" maxlength="6" pattern="[1-9][0-9]{5}" placeholder="6-digit PIN code"></div>
        <div class="field"><label>City / Town</label><input id="city" name="city" required placeholder="City or town"></div>
        <div class="field"><label>District</label><input id="district" name="district" required placeholder="District"></div>
        <div class="field"><label>State</label><input id="state" name="state" required placeholder="State"></div>
        <div class="field full"><p class="form-help" id="pinHelp">Enter a valid PIN code to look up district and state. You can also type these fields manually.</p></div>
        <div class="field full"><label>Payment method</label><div class="payment-options">
          <label><input type="radio" name="paymentMethod" value="COD" checked> Cash on Delivery</label>
          <label><input type="radio" name="paymentMethod" value="UPI"> UPI (demo)</label>
          <label><input type="radio" name="paymentMethod" value="CARD"> Card (demo)</label>
        </div><p class="form-help">Demo checkout only. No real payment is processed.</p></div>
      </div>
      <div id="checkoutError"></div><button class="full-button">Place order</button>
    </form>`,true);
  let pinTimer;
  let pinLookupVersion = 0;
  $("#pincode").addEventListener("input",()=>{
    clearTimeout(pinTimer);
    const pin=$("#pincode").value.replace(/\D/g,"").slice(0,6);
    $("#pincode").value=pin;
    const lookupVersion = ++pinLookupVersion;
    if(pin.length!==6){
      $("#pinHelp").textContent="Enter all 6 digits. District and state can also be entered manually.";
      return;
    }
    $("#pinHelp").textContent="Looking up PIN code...";
    pinTimer=setTimeout(async()=>{
      try{
        const data=await api(`/api/pincode/${pin}`);
        // Ignore an older response if the user has entered a different PIN meanwhile.
        if(lookupVersion!==pinLookupVersion || $("#pincode")?.value!==pin) return;
        $("#district").value=data.district||"";
        $("#state").value=data.state||"";
        $("#city").value=data.city||data.district||"";
        $("#pinHelp").textContent=`Address found: ${data.district}, ${data.state}. You can edit these fields if needed.`;
      }catch(e){
        if(lookupVersion!==pinLookupVersion || !$("#pinHelp")) return;
        $("#pinHelp").textContent=e.message+" You can enter the address manually.";
      }
    },450);
  });
  $("#checkoutForm").onsubmit=async e=>{
    e.preventDefault();const body=Object.fromEntries(new FormData(e.target));
    try{const result=await api("/api/orders",{method:"POST",body:JSON.stringify(body)});closeModal();await refreshCartCount();openModal("Order confirmed",`<div class="empty-state"><b>Thank you for your order!</b>Your order #${result.orderId} has been placed.<p>Order total: <strong>${money(result.total)}</strong></p><span class="order-status">Order placed</span></div><button class="full-button" id="viewOrders">View my orders</button>`);$("#viewOrders").onclick=showOrders;}
    catch(err){$("#checkoutError").innerHTML=`<div class="notice error">${escapeHtml(err.message)}</div>`;}
  };
}
async function showOrders(){
  if(!currentUser)return authModal();
  const orders=await api("/api/orders");
  openModal("My orders",orders.length?orders.map(o=>`<div class="order-row"><div><h3>Order #${o.id}</h3><small>${new Date(o.created_at+"Z").toLocaleString()} · ${o.payment_method}</small></div><span class="order-status">${escapeHtml(o.status)}</span><b>${money(o.total)}</b><button class="text-button" data-order="${o.id}">Details</button></div>`).join(""):`<div class="empty-state"><b>No orders yet</b>Your placed orders will appear here.</div>`,true);
  $$("[data-order]").forEach(btn=>btn.onclick=()=>showOrderDetail(btn.dataset.order));
}
async function showOrderDetail(id){
  const o=await api(`/api/orders/${id}`);
  openModal(`Order #${o.id}`,`<div class="notice">Status: ${escapeHtml(o.status)} · Payment: ${escapeHtml(o.payment_status)}</div>
    <p class="form-help">${escapeHtml(o.full_name)} · ${escapeHtml(o.phone)}<br>${escapeHtml(o.address)}, ${escapeHtml(o.city)}, ${escapeHtml(o.district)}, ${escapeHtml(o.state)} - ${escapeHtml(o.pincode)}</p>
    ${o.items.map(i=>`<div class="order-row"><div><h3>${escapeHtml(i.product_name)}</h3><small>${i.quantity} × ${money(i.price)}</small></div><b>${money(i.quantity*i.price)}</b></div>`).join("")}
    <div class="summary-line"><span>Total</span><span>${money(o.total)}</span></div><button class="full-button" id="backOrders">Back to orders</button>`,true);
  $("#backOrders").onclick=showOrders;
}
async function accountAction(){
  if(!currentUser)return authModal();
  openModal("Your account",`<div class="notice">Logged in as ${escapeHtml(currentUser.name)}<br>${escapeHtml(currentUser.email)}</div><button class="full-button" id="accountOrders">My orders</button><br><br><button class="full-button" id="logoutButton" style="background:#8a4d45">Logout</button>`);
  $("#accountOrders").onclick=showOrders;
  $("#logoutButton").onclick=async()=>{await api("/api/auth/logout",{method:"POST"});currentUser=null;closeModal();await refreshUser();notify("Logged out.");};
}
$("#productGrid").addEventListener("click",e=>{
  const add=e.target.closest("[data-add]");if(add){e.stopPropagation();addToCart(add.dataset.add);return;}
  const image=e.target.closest("[data-product]");if(image)showProduct(image.dataset.product);
});
$("#categoryFilters").addEventListener("click",e=>{
  const btn=e.target.closest("[data-category]");if(!btn)return;
  currentCategory=btn.dataset.category;$$(".filter").forEach(x=>x.classList.toggle("active",x===btn));loadProducts();
});
$("#searchInput").addEventListener("input",()=>{clearTimeout(window.searchTimer);window.searchTimer=setTimeout(loadProducts,250);});
$$("[data-view='cart']").forEach(x=>x.addEventListener("click",showCart));
$$("[data-view='orders']").forEach(x=>x.addEventListener("click",showOrders));
$$("[data-scroll-products]").forEach(x=>x.addEventListener("click",()=>$("#productsSection").scrollIntoView({behavior:"smooth"})));
$("#accountButton").onclick=accountAction;
(async()=>{try{await refreshUser();await loadProducts();}catch(e){notify("Could not connect to the server. Please refresh.");}})();
