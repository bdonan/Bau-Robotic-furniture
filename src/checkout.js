// checkout.js — the one place real payments plug in, and the order-by-email ending used until they do.
//
// Card details are never collected on this page. To take payments:
//   1. Run a small server route (for example with Stripe Checkout) that receives the order below,
//      RECOMPUTES the price from the design itself (never trust a price sent by the browser),
//      creates a hosted checkout session and replies with { url }.
//   2. Put that route's address in PAYMENT.endpoint.
// The visitor is then sent to the provider's secure page and returns to your success URL.

export const PAYMENT = {
  endpoint: '', // e.g. '/api/checkout' — empty means payments are not connected yet
};

// Until payments are connected, checkout ends with an order request: the visitor's own email app
// opens with the design and delivery details filled in, and nothing leaves the page until they press send.
export const ORDER = {
  email: 'studio@example.com', // PLACEHOLDER: replace with the studio's real order address
};

export const paymentConnected = () => !!PAYMENT.endpoint;

/**
 * Plain-text body of the order request (also used by "Copy full order email"). Pure, runs in Node.
 */
export function orderEmailBody(order) {
  const d = order.delivery || {};
  const cityLine = `${d.city || ''}${d.state ? ', ' + d.state : ''}${d.zip ? ' ' + d.zip : ''}`.trim();
  return [
    'Hello,', '', "I'd like to order this piece:", '',
    `Design: ${order.design}`, `Piece: ${order.piece}`, `Size: ${order.size}`, `Finish: ${order.material}`,
    `Estimated price: ${order.estimateText} (estimate from the configurator)`, '',
    'Deliver to:', d.name, d.street, ...(d.apt ? [d.apt] : []), cityLine, d.country, '',
    `My email: ${d.email}`, '', `Design link: ${order.link}`, '',
    'Please confirm the final price and a delivery date.',
  ].join('\r\n');
}

/**
 * A mailto: link for the order request. Pure, so it runs in Node too.
 * @param {{design:string, link:string, piece:string, size:string, material:string, estimateText:string, delivery:object}} order
 */
export function orderEmail(order) {
  const subject = `Order request: ${order.piece}, ${order.design}`;
  return `mailto:${ORDER.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(orderEmailBody(order))}`;
}

/**
 * @param {{design:string, link:string, model:string, material:string, estimate:number, currency:string, delivery:object}} order
 * @returns {Promise<{ok:boolean, message?:string}>}
 */
export async function startPayment(order) {
  if (!PAYMENT.endpoint) {
    return { ok: false, message: "Online payment isn't connected yet, so nothing was charged. Send an order request instead." };
  }
  try {
    const r = await fetch(PAYMENT.endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(order) });
    if (!r.ok) throw new Error(String(r.status));
    const { url } = await r.json();
    if (!url) throw new Error('no url');
    location.assign(url);
    return { ok: true };
  } catch (e) {
    return { ok: false, message: "The payment page couldn't be opened. Nothing was charged; please try again in a moment." };
  }
}
