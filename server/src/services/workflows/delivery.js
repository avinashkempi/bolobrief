import { finding } from './review-contract.js';

function readRows(source, received) {
  return source.text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((quote) => {
    const [item, quantity, unit, damaged = '', ...extra] = quote.split('|').map((part) => part.trim());
    const count = /^\d{1,12}$/.test(quantity) ? Number(quantity) : null;
    const damage = /^\d{1,12}$/.test(damaged) ? Number(damaged) : null;
    return {
      item, count, unit, damage, evidence: { sourceId: source.sourceId, quote },
      valid: Boolean(item && unit && count !== null && !extra.length &&
        (received ? !damaged || (damage !== null && damage <= count) : !damaged)),
    };
  });
}

const key = ({ item, unit }) => JSON.stringify([item.toLowerCase(), unit.toLowerCase()]);

export function reviewDelivery({ references, confirmed, input, followUps }) {
  const order = references.filter(({ type }) => type === 'order');
  const received = references.filter(({ type }) => type === 'received');
  const needed = [];
  if (!order.length) needed.push('Invoice or order lines in Item | Quantity | Unit format.');
  if (!received.length) needed.push('Received counts in Item | Quantity | Unit | Damaged quantity format.');
  if (!confirmed) needed.push('Confirm the order and received quantities, units, pack sizes and any damaged counts.');
  if (needed.length) {
    const spokenRows = [input, ...followUps.map(({ text }) => text)].join('\n').split(/\r?\n|(?<=[.!?])\s+/u).map((line) =>
      line.match(/^received\s+(\d{1,12})\s+(\S+)\s+of\s+(.+?)(?:\s*,\s*(\d{1,12})\s+damaged)?[.!]?$/i))
      .filter(Boolean).map(([, count, unit, item, damage]) => [item, count, unit, damage || ''].join(' | '));
    return { needed, ...(spokenRows.length && !received.length ? { details: { suggestedReceived: [...new Set(spokenRows)].join('\n') } } : {}) };
  }

  const orderedRows = order.flatMap((source) => readRows(source, false));
  const receivedRows = received.flatMap((source) => readRows(source, true));
  if (orderedRows.length + receivedRows.length > 30) {
    return { needed: ['Provide up to 30 total order and received lines in one review.'] };
  }
  const findings = [];
  const discrepancies = [];
  const keys = new Set([...orderedRows, ...receivedRows].filter(({ valid }) => valid).map(key));

  for (const [index, row] of [...orderedRows, ...receivedRows].entries()) {
    if (!row.valid) findings.push(finding(`row-${index}`, 'unverified', 'Unclear delivery line',
      'The supplied row could not be interpreted as a quantity and unit.', 'Check the item, whole-number count, unit and damaged count.', [row.evidence]));
  }
  for (const [index, itemKey] of [...keys].entries()) {
    const expected = orderedRows.filter((row) => row.valid && key(row) === itemKey);
    const actual = receivedRows.filter((row) => row.valid && key(row) === itemKey);
    const { item, unit } = expected[0] || actual[0];
    const evidence = [...expected, ...actual].map((row) => row.evidence);
    const unclearRow = [...orderedRows, ...receivedRows].some((row) =>
      !row.valid && row.item?.toLowerCase() === item.toLowerCase());
    if (expected.length !== 1 || actual.length !== 1 || unclearRow) {
      findings.push(finding(`match-${index}`, 'ambiguous', item,
        'One matching order row and one received row are needed. The item or unit differs, or a matching row is absent or repeated.',
        'Confirm the item, unit and pack size, then enter one row on each side. Enter zero for a confirmed non-delivery.', evidence));
      continue;
    }
    const ordered = expected[0].count;
    const counted = actual[0].count;
    const damaged = actual[0].damage;
    const difference = counted - ordered;
    if (difference || damaged) {
      discrepancies.push({ item, unit, ordered, received: counted, difference, damaged, evidence });
      const checked = `${counted} received − ${ordered} ordered = ${difference} ${unit}.${damaged ? ` Damaged within received count: ${damaged} ${unit}.` : ''}`;
      findings.push(finding(`difference-${index}`, 'conflicting', item, checked,
        'Ask the supplier to reconcile the difference or confirm how damaged units will be handled.', evidence));
    }
    if (damaged === null) findings.push(finding(`condition-${index}`, 'unverified', item,
      'The damaged quantity is blank in the received line.', 'Enter the damaged quantity, or zero after checking condition.', [actual[0].evidence]));
  }
  return {
    findings,
    details: { discrepancies },
    draft: discrepancies.length ? ['Hello, could you help reconcile these delivery lines?', '',
      ...discrepancies.map(({ item, unit, ordered, received: count, damaged }) =>
        `- ${item}: ordered ${ordered} ${unit}, received ${count} ${unit}${damaged ? `, including ${damaged} damaged` : ''}.`),
      '', 'Please let us know the next step. Thank you.'].join('\n') : null,
  };
}
