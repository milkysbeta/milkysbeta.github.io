(() => {
  const measurementId = document.querySelector('meta[name="sweetfix-ga4-id"]')?.content?.trim() || '';
  const validMeasurementId = /^G-[A-Z0-9]+$/i.test(measurementId);

  if (validMeasurementId) {
    window.dataLayer = window.dataLayer || [];
    window.gtag = window.gtag || function gtag(){ window.dataLayer.push(arguments); };
    window.gtag('js', new Date());
    window.gtag('config', measurementId, { anonymize_ip: true });
    const script = document.createElement('script');
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`;
    document.head.append(script);
  }

  window.sfTrack = (name, details = {}) => {
    const safeName = String(name || '').replace(/[^a-z0-9_]/gi, '_').slice(0, 64);
    if (!safeName) return;
    if (validMeasurementId) window.gtag('event', safeName, details);
    if (location.hostname === '127.0.0.1' || location.hostname === 'localhost') {
      fetch('/api/analytics/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: safeName, path: location.pathname, details })
      }).catch(() => {});
    }
  };

  document.addEventListener('click', (event) => {
    const target = event.target.closest('a,button');
    if (!target) return;
    const href = target.getAttribute('href') || '';
    if (target.matches('.request-trigger')) window.sfTrack('service_request_open', { service: target.dataset.service || 'general' });
    if (href.startsWith('tel:')) window.sfTrack('phone_click');
    if (href.includes('wa.me/')) window.sfTrack('whatsapp_click');
    if (href.startsWith('mailto:')) window.sfTrack('email_click');
    if (target.matches('[data-product-buy],[data-product-buy-secondary]')) window.sfTrack('purchase_intent');
  });

  if (location.pathname.startsWith('/shop/item')) window.sfTrack('product_view', { item: new URLSearchParams(location.search).get('id') || 'unknown' });
})();
