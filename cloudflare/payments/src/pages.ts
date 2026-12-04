// The small web pages the Worker serves at /pay (FitBuddy has no website).
//   /pay?m=<sandbox|production>&s=<payment_session_id>  opens Cashfree checkout
//   /pay?done=1                                         Cashfree sends the user here afterwards
// Everything taken from the URL is HTML-escaped before it goes into the page.
import { escapeHtml, html } from './http';

export const APP_LINK = 'fitbuddy://premium?check=1';

function page(title: string, body: string, head = ''): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${escapeHtml(title)}</title>
<style>
  body { margin: 0; font-family: system-ui, -apple-system, Roboto, sans-serif; background: #f6f7fb; color: #1d1f24;
         display: flex; min-height: 100vh; align-items: center; justify-content: center; }
  main { max-width: 360px; padding: 32px 24px; text-align: center; }
  h1 { font-size: 22px; margin: 0 0 12px; }
  p { font-size: 16px; line-height: 1.5; color: #4a4f5a; margin: 0 0 24px; }
  .btn { display: inline-block; padding: 14px 28px; border-radius: 12px; background: #4f46e5; color: #fff;
         font-size: 17px; font-weight: 600; text-decoration: none; border: 0; cursor: pointer; }
  .hidden { display: none; }
</style>
${head}
</head>
<body><main>${body}</main></body>
</html>`;
}

/** Page that opens Cashfree checkout for a payment session. */
export function checkoutPage(mode: string, sessionId: string): Response {
  if ((mode !== 'sandbox' && mode !== 'production') || !sessionId || sessionId.length > 1000) {
    return html(
      page(
        'Payment link problem',
        `<h1>This payment link doesn't work</h1><p>Go back to FitBuddy and tap the buy button again.</p>`,
      ),
      400,
    );
  }
  // The session id and mode go into data- attributes (escaped), and the script reads them from
  // there, so nothing from the URL is ever pasted into JavaScript.
  const body = `
<div id="pay" data-mode="${escapeHtml(mode)}" data-session="${escapeHtml(sessionId)}">
  <h1>Opening secure checkout…</h1>
  <p id="msg">Please wait a moment.</p>
  <button id="retry" class="btn hidden" type="button">Try again</button>
</div>
<script src="https://sdk.cashfree.com/js/v3/cashfree.js"></script>
<script>
  (function () {
    var el = document.getElementById('pay');
    var msg = document.getElementById('msg');
    var retry = document.getElementById('retry');
    function fail() {
      msg.textContent = "Checkout didn't open. Check your internet connection and try again.";
      retry.className = 'btn';
    }
    function go() {
      try {
        if (typeof Cashfree !== 'function') return fail();
        Cashfree({ mode: el.dataset.mode }).checkout({
          paymentSessionId: el.dataset.session,
          redirectTarget: '_self'
        });
      } catch (e) {
        fail();
      }
    }
    retry.addEventListener('click', function () { location.reload(); });
    go();
  })();
</script>`;
  return html(page('FitBuddy Pro checkout', body));
}

/** Page Cashfree returns to after checkout. */
export function donePage(): Response {
  const body = `
<h1>Payment received</h1>
<p>Thanks! Go back to FitBuddy: it checks the payment and turns on Pro in a moment. (If you cancelled, nothing was charged.)</p>
<a class="btn" href="${escapeHtml(APP_LINK)}">Back to FitBuddy</a>`;
  return html(page('Back to FitBuddy', body));
}

export function notFoundPage(): Response {
  return html(page('Not found', '<h1>Nothing here</h1><p>Open FitBuddy to manage your Pro plan.</p>'), 404);
}
