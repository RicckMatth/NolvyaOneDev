/* The visual canvas is intentionally script-disabled. Preserve the source while
   rendering scripts and inline handlers as inert data in that canvas only. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.NolvyaVisualDocument = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const scriptMark = 'data-nv-editor-script';
  const eventMark = 'data-nv-editor-events';
  function freeze(doc) {
    doc.querySelectorAll('script').forEach(el => {
      const attrs = [...el.attributes].map(a => [a.name, a.value]);
      attrs.forEach(([name]) => el.removeAttribute(name));
      el.setAttribute(scriptMark, JSON.stringify(attrs));
      el.setAttribute('type', 'application/x-nolvya-inert');
    });
    doc.querySelectorAll('*').forEach(el => {
      const events = [...el.attributes].filter(a => /^on[a-z]/i.test(a.name)).map(a => [a.name, a.value]);
      if (!events.length) return;
      events.forEach(([name]) => el.removeAttribute(name));
      el.setAttribute(eventMark, JSON.stringify(events));
    });
    return doc;
  }
  function thaw(root) {
    const all = [...root.querySelectorAll('[' + scriptMark + '],[' + eventMark + ']')];
    if (root.hasAttribute?.(scriptMark) || root.hasAttribute?.(eventMark)) all.unshift(root);
    all.forEach(el => {
      if (el.hasAttribute(scriptMark)) {
        let attrs; try { attrs = JSON.parse(el.getAttribute(scriptMark)); } catch { return; }
        el.removeAttribute(scriptMark); el.removeAttribute('type');
        if (Array.isArray(attrs)) attrs.forEach(([name, value]) => el.setAttribute(name, value));
      }
      if (el.hasAttribute(eventMark)) {
        let attrs; try { attrs = JSON.parse(el.getAttribute(eventMark)); } catch { return; }
        el.removeAttribute(eventMark);
        if (Array.isArray(attrs)) attrs.forEach(([name, value]) => { if (!el.hasAttribute(name)) el.setAttribute(name, value); });
      }
    });
    return root;
  }
  return { freeze, thaw };
});
