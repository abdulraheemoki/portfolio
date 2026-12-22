/* Tiny runtime for the portfolio pages: fills {{holes}}, repeats <sc-for>, wires onClick, and patches the page in place on each update. */
(function () {
  var Theme = {
    get: function () { try { var v = localStorage.getItem('abdul-theme'); return v === null ? true : v === 'dark'; } catch (e) { return true; } },
    set: function (dark) { try { localStorage.setItem('abdul-theme', dark ? 'dark' : 'light'); } catch (e) {} }
  };
  window.Theme = Theme;
  function DCLogic(props) { this.props = props || {}; this.state = {}; }
  DCLogic.prototype.setState = function (patch) {
    var s = typeof patch === 'function' ? patch(this.state) : patch;
    for (var k in s) this.state[k] = s[k];
    var self = this;
    if (!this._q) { this._q = true; Promise.resolve().then(function () { self._q = false; self._render(); }); }
  };
  DCLogic.prototype.forceUpdate = function () { this._render(); };
  window.DCLogic = DCLogic;

  var HOLE = /\{\{\s*([^}]+?)\s*\}\}/g;
  function look(path, scope) {
    if (path === 'true') return true; if (path === 'false') return false;
    if (/^-?\d+(\.\d+)?$/.test(path)) return Number(path);
    var parts = path.split('.'), v = scope;
    for (var i = 0; i < parts.length; i++) { if (v == null) return undefined; v = v[parts[i]]; }
    return v;
  }
  function whole(str) { var m = str.match(/^\s*\{\{\s*([^}]+?)\s*\}\}\s*$/); return m ? m[1] : null; }
  function interp(str, scope) { return str.replace(HOLE, function (_, p) { var v = look(p, scope); return v == null ? '' : String(v); }); }

  function build(node, scope, out) {
    if (node.nodeType === 3) { out.push(document.createTextNode(node.nodeValue.indexOf('{{') < 0 ? node.nodeValue : interp(node.nodeValue, scope))); return; }
    if (node.nodeType !== 1) return;
    var tag = node.tagName.toLowerCase();
    if (tag === 'sc-for') {
      var list = look(whole(node.getAttribute('list')), scope) || [], as = node.getAttribute('as') || 'item';
      list.forEach(function (it, i) {
        var s = Object.create(scope); s[as] = it; s.$index = i;
        node.childNodes.forEach(function (c) { build(c, s, out); });
      });
      return;
    }
    if (tag === 'sc-if') {
      if (look(whole(node.getAttribute('value')), scope)) node.childNodes.forEach(function (c) { build(c, scope, out); });
      return;
    }
    var el = document.createElementNS(node.namespaceURI, node.localName);
    el._on = {};
    for (var i = 0; i < node.attributes.length; i++) {
      var a = node.attributes[i], n = a.name, v = a.value;
      if (/^hint-/.test(n)) continue;
      if (/^on[a-z]+$/.test(n)) { var fn = look(whole(v) || '', scope); if (typeof fn === 'function') el._on[n.slice(2)] = fn; continue; }
      if (v.indexOf('{{') >= 0) {
        var w = whole(v);
        if (w) { var val = look(w, scope); if (val === false || val == null) continue; v = String(val); } else v = interp(v, scope);
      }
      el.setAttribute(n, v);
    }
    var kids = [];
    (node.content || node).childNodes.forEach(function (c) { build(c, scope, kids); });
    kids.forEach(function (k) { el.appendChild(k); });
    out.push(el);
  }

  function sameKind(a, b) { return a.nodeType === b.nodeType && (a.nodeType !== 1 || a.tagName === b.tagName); }
  function morph(a, b) {
    if (a.nodeType === 3) { if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue; return; }
    var i, at;
    for (i = a.attributes.length - 1; i >= 0; i--) { at = a.attributes[i].name; if (!b.hasAttribute(at)) a.removeAttribute(at); }
    for (i = 0; i < b.attributes.length; i++) { at = b.attributes[i]; if (a.getAttribute(at.name) !== at.value) a.setAttribute(at.name, at.value); }
    wire(a, b._on || {});
    var ac = a.childNodes, bc = Array.prototype.slice.call(b.childNodes);
    for (i = 0; i < bc.length; i++) {
      if (i < ac.length && sameKind(ac[i], bc[i])) morph(ac[i], bc[i]);
      else if (i < ac.length) a.replaceChild(adopt(bc[i]), ac[i]);
      else a.appendChild(adopt(bc[i]));
    }
    while (ac.length > bc.length) a.removeChild(a.lastChild);
  }
  function wire(el, on) {
    el._fns = el._fns || {};
    Object.keys(el._fns).forEach(function (ev) { if (!on[ev]) { el.removeEventListener(ev, el._h[ev]); delete el._fns[ev]; } });
    el._h = el._h || {};
    Object.keys(on).forEach(function (ev) {
      if (!el._h[ev]) { el._h[ev] = function (e) { var f = el._fns[ev]; if (f) f(e); }; el.addEventListener(ev, el._h[ev]); }
      el._fns[ev] = on[ev];
    });
  }
  function adopt(n) {
    if (n.nodeType === 1) { wire(n, n._on || {}); n.childNodes.forEach(adoptKids); }
    return n;
  }
  function adoptKids(n) { if (n.nodeType === 1) { wire(n, n._on || {}); n.childNodes.forEach(adoptKids); } }

  window.mountDC = function (Component) {
    var tpl = document.getElementById('dc-template'), root = document.getElementById('dc-root');
    var c = new Component({});
    c._render = function () {
      var out = [], frag = document.createElement('div'), vals = c.renderVals();
      frag.id = 'dc-root';
      tpl.content.childNodes.forEach(function (n) { build(n, vals, out); });
      out.forEach(function (n) { frag.appendChild(n); });
      morph(root, Object.assign(frag, { _on: {} }));
    };
    c._render();
    if (c.componentDidMount) c.componentDidMount();
  };
})();
