/* Bro Ads web SDK. BroAds.show({ type, onShown, onClicked }) -> Promise<{ status, clicked, reason }> */
(() => {
  const origin = new URL(document.currentScript.src).origin;
  let active = false;

  function show({ type = 'any', onShown, onClicked } = {}) {
    if (active) return Promise.resolve({ status: 'failed', clicked: false, reason: 'an ad is already showing' });
    active = true;
    return new Promise((resolve) => {
      const frame = document.createElement('iframe');
      const before = document.activeElement;
      const overflow = document.documentElement.style.overflow;
      let clicked = false;
      frame.src = `${origin}/ad?type=${encodeURIComponent(type)}`;
      frame.allow = 'autoplay';
      frame.title = 'Ad';
      frame.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:0;margin:0;background:#000;z-index:2147483647';

      const finish = (status, reason) => {
        clearTimeout(watchdog);
        removeEventListener('message', onMessage);
        frame.remove();
        document.documentElement.style.overflow = overflow;
        if (before && before.focus) before.focus();
        active = false;
        resolve({ status, clicked, reason });
      };
      const call = (fn, arg) => { try { if (fn) fn(arg); } catch (e) { console.error(e); } };
      const onMessage = (e) => {
        if (e.source !== frame.contentWindow || e.origin !== origin || !e.data || e.data.source !== 'bro-ads') return;
        if (e.data.event === 'shown') { clearTimeout(watchdog); frame.focus(); call(onShown, e.data); }
        if (e.data.event === 'clicked') { clicked = true; call(onClicked, e.data); }
        if (e.data.event === 'closed') finish('closed');
        if (e.data.event === 'failed') finish('failed', e.data.reason);
      };
      const watchdog = setTimeout(() => finish('failed', 'timed out'), 12000);
      addEventListener('message', onMessage);
      document.documentElement.style.overflow = 'hidden';
      document.body.append(frame);
    });
  }
  window.BroAds = { show };
})();
