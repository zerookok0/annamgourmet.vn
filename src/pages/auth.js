/**
 * src/pages/auth.js — 登录 / 注册 / 账户中心（本地态，任意账号密码直接登录成功）
 */
import { login, register, user, orders, logout, wishlist } from '../lib/store.js';
import { VND, esc } from '../lib/fmt.js';
import { toast } from '../ui/shell.js';

export function renderLogin() {
  return `<div class="page-title-wrapper"><h1 class="page-title"><span class="base">Customer Login</span></h1></div>
<div class="login-container">
  <div class="block block-customer-login">
    <div class="block-title"><strong id="block-customer-login-heading" role="heading">Registered Customers</strong></div>
    <div class="block-content">
      <p class="block-note">If you have an account, sign in with your email address.</p>
      <form class="form form-login" id="login-form" novalidate>
        <fieldset class="fieldset login">
          <div class="field email required"><label class="label" for="email"><span>Email</span></label>
            <div class="control"><input name="email" id="email" type="email" class="input-text" autocomplete="email" required></div></div>
          <div class="field password required"><label class="label" for="pass"><span>Password</span></label>
            <div class="control"><input name="password" id="pass" type="password" class="input-text" autocomplete="current-password" required></div></div>
          <div class="field choice"><input type="checkbox" id="remember" checked><label for="remember"><span>Remember me</span></label></div>
          <div class="actions-toolbar">
            <div class="primary"><button type="submit" class="action login primary"><span>Sign In</span></button></div>
            <div class="secondary"><a class="action remind" href="#"><span>Forgot Your Password?</span></a></div>
          </div>
        </fieldset>
      </form>
    </div>
  </div>
  <div class="block block-new-customer">
    <div class="block-title"><strong role="heading">New Customers</strong></div>
    <div class="block-content">
      <p>Creating an account has many benefits: check out faster, keep more than one address, track orders and more.</p>
      <a class="action create primary" href="/customer/account/create/"><span>Create an Account</span></a>
    </div>
  </div>
</div>`;
}

export function initLogin() {
  const f = document.getElementById('login-form');
  if (!f) return;
  f.addEventListener('submit', (e) => {
    e.preventDefault();
    const d = new FormData(f);
    login(d.get('email'), d.get('password'), d.get('remember'));
    toast('Signed in successfully');
    setTimeout(() => (location.href = '/customer/account/'), 700);
  });
}

export function renderRegister() {
  return `<div class="page-title-wrapper"><h1 class="page-title"><span class="base">Create New Customer Account</span></h1></div>
<form class="form create account form-create-account" id="register-form" novalidate>
  <fieldset class="fieldset create info">
    <legend class="legend"><span>Personal Information</span></legend><br>
    <div class="field field-name-firstname required"><label class="label" for="firstname"><span>First Name</span></label>
      <div class="control"><input type="text" id="firstname" name="firstname" class="input-text" required></div></div>
    <div class="field field-name-lastname required"><label class="label" for="lastname"><span>Last Name</span></label>
      <div class="control"><input type="text" id="lastname" name="lastname" class="input-text" required></div></div>
    <div class="field choice newsletter"><input type="checkbox" name="newsletter" id="newsletter" checked>
      <label for="newsletter" class="label"><span>Sign Up for Newsletter</span></label></div>
  </fieldset>
  <fieldset class="fieldset create account">
    <legend class="legend"><span>Sign-in Information</span></legend><br>
    <div class="field required"><label for="reg-email" class="label"><span>Email</span></label>
      <div class="control"><input type="email" name="email" id="reg-email" class="input-text" required></div></div>
    <div class="field required"><label for="reg-pass" class="label"><span>Password</span></label>
      <div class="control"><input type="password" name="password" id="reg-pass" class="input-text" required></div></div>
    <div class="field required"><label for="reg-pass2" class="label"><span>Confirm Password</span></label>
      <div class="control"><input type="password" name="password2" id="reg-pass2" class="input-text" required></div></div>
  </fieldset>
  <div class="actions-toolbar">
    <div class="primary"><button type="submit" class="action submit primary"><span>Create an Account</span></button></div>
    <div class="secondary"><a class="action back" href="/customer/account/login/"><span>Back</span></a></div>
  </div>
</form>`;
}

export function initRegister() {
  const f = document.getElementById('register-form');
  if (!f) return;
  f.addEventListener('submit', (e) => {
    e.preventDefault();
    const d = new FormData(f);
    register({
      firstname: d.get('firstname'),
      lastname: d.get('lastname'),
      email: d.get('email'),
      password: d.get('password'),
      newsletter: !!d.get('newsletter'),
    });
    toast('Account created — you are now signed in');
    setTimeout(() => (location.href = '/customer/account/'), 700);
  });
}

export function renderAccount() {
  const u = user();
  if (!u) {
    location.replace('/customer/account/login/');
    return '';
  }
  const list = orders();
  const wl = wishlist();
  const rows = list.length
    ? list
        .map(
          (o) => `<tr><td>${esc(o.order_number)}</td><td>${new Date(o.createdAt || o.paidAt || Date.now()).toLocaleDateString('en-GB')}</td><td>${VND(o.total || 0)}</td><td>${o.status === 'paid' ? 'Processing' : 'Pending'}</td><td><a href="/order/${esc(o.order_number)}">View</a></td></tr>`
        )
        .join('')
    : '<tr><td colspan="5">You have placed no orders.</td></tr>';

  return `<div class="page-title-wrapper"><h1 class="page-title"><span class="base">My Account</span></h1></div>
<div class="account-container">
  <aside class="account-nav">
    <ul>
      <li class="current"><strong>Account Dashboard</strong></li>
      <li><a href="/customer/account/">Account Information</a></li>
      <li><a href="/wishlist/">My Wish List (${wl.length})</a></li>
      <li><a href="/checkout/cart/">My Cart</a></li>
      <li><a href="/customer/account/logout/">Sign Out</a></li>
    </ul>
  </aside>
  <div class="account-main">
    <div class="block block-dashboard-info">
      <div class="block-title"><strong>Account Information</strong></div>
      <div class="block-content">
        <div class="box box-information"><strong class="box-title">Contact Information</strong>
          <div class="box-content"><p>${esc(u.firstname)} ${esc(u.lastname || '')}<br>${esc(u.email)}</p></div></div>
      </div>
    </div>
    <div class="block block-dashboard-orders">
      <div class="block-title"><strong>Recent Orders</strong></div>
      <div class="table-wrapper orders-recent">
        <table class="data table table-order-items"><thead><tr><th>Order #</th><th>Date</th><th>Order Total</th><th>Status</th><th></th></tr></thead>
        <tbody>${rows}</tbody></table>
      </div>
    </div>
  </div>
</div>`;
}

export function initAccount() {
  document.querySelectorAll('.account-nav a[href="/customer/account/logout/"]').forEach((a) =>
    a.addEventListener('click', (e) => {
      e.preventDefault();
      logout();
      location.href = '/';
    })
  );
}
