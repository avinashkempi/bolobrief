import { finding } from './review-contract.js';
import { deliveryRow } from './specialist-inputs.js';

function readRows(source, received) {
  return source.text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((quote) => {
    const [item, quantity, unit, damaged = '', ...extra] = quote.split('|').map((part) => part.trim());
    const count = /^\d{1,12}$/.test(quantity) ? Number(quantity) : null;
    const damage = /^\d{1,12}$/.test(damaged) ? Number(damaged) : null;
    return {
      item, count, unit, damage, evidence: { sourceId: source.sourceId, quote },
      valid: Boolean(deliveryRow.shape.item.safeParse(item).success && unit &&
        deliveryRow.shape.orderUnit.safeParse(unit).success && count !== null && !extra.length &&
        (received ? !damaged || (damage !== null && damage <= count) : !damaged)),
    };
  });
}

const key = ({ item, unit }) => JSON.stringify([item.toLowerCase(), unit.toLowerCase()]);

export function reviewDelivery({ references, confirmed, input, followUps, typedInputs }) {
  if (typedInputs?.rows?.length) return reconcileTyped(typedInputs.rows, confirmed);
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
  const rows = [];
  const keys = new Set([...orderedRows, ...receivedRows].filter(({ valid }) => valid).map(key));

  for (const [index, row] of [...orderedRows, ...receivedRows].entries()) {
    if (!row.valid) findings.push(finding(`row-${index}`, 'unverified', 'Unclear delivery line',
      'The supplied row could not be interpreted as a quantity and unit.', 'Use a short item name and unit. Check the whole-number count and damaged count.', [row.evidence]));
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
    const row = { item, unit, ordered, received: counted, damaged, evidence, ...quantities(ordered, counted, damaged) };
    rows.push(row);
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
    output: { rows, ...summarize(rows) },
    draft: discrepancies.length ? ['Hello, could you help reconcile these delivery lines?', '',
      ...discrepancies.map(({ item, unit, ordered, received: count, damaged }) =>
        `- ${item}: ordered ${ordered} ${unit}, received ${count} ${unit}${damaged ? `, including ${damaged} damaged` : ''}.`),
      '', 'Please let us know the next step. Thank you.'].join('\n') : null,
  };
}

function summarize(rows) {
  const report = ['Spot the Gap · Delivery discrepancy report', ...rows.map((row) =>
    row.shortage === undefined ? `${row.item}: awaiting confirmation`
      : `${row.item}: ${row.ordered} ordered, ${row.received} received, ${row.shortage} short, ${row.excess} excess, ${row.damaged ?? 'unknown'} damaged, ${row.undamaged ?? 'unknown'} undamaged (${row.unit}).`)].join('\n');
  const differences = rows.filter(({ shortage, excess, damaged }) => shortage || excess || damaged);
  const supplierMessage = differences.length ? ['Hello, could you help reconcile these delivery lines?', '',
    ...differences.map(({ item, unit, ordered, received, damaged }) =>
      `- ${item}: ordered ${ordered} ${unit}, received ${received} ${unit}${damaged ? `, including ${damaged} damaged` : ''}.`),
    '', 'Please let us know the next step. Thank you.'].join('\n') : '';
  return { report, supplierMessage };
}

function reconcileTyped(rows, confirmed) {
  const findings = [];
  const keys = rows.map(({ item }) => item.toLowerCase());
  const reconciled = rows.map((row, index) => {
    const { item, ordered, received, damaged, orderUnit, receivingUnit, orderPack, receivedPack, baseUnit } = row;
    const evidence = [{ sourceId: `delivery:${row.id}`, quote: JSON.stringify(row) }];
    const converts = orderPack !== null || receivedPack !== null;
    const sameUnit = orderUnit && receivingUnit && orderUnit.toLowerCase() === receivingUnit.toLowerCase();
    const missingCount = ordered === null || received === null;
    const invalidMatch = keys.indexOf(keys[index]) !== keys.lastIndexOf(keys[index]);
    const unitsKnown = converts ? Boolean(orderUnit && receivingUnit && baseUnit && orderPack && receivedPack) : sameUnit;
    if (!confirmed || missingCount || invalidMatch || !unitsKnown || (damaged !== null && damaged > received)) {
      findings.push(finding(`row-${index}`, missingCount ? 'missing' : 'ambiguous', item,
        'Checked the matched row, its units, quantities and condition.',
        'Confirm one match, both counts, equivalent units or both pack sizes, and damage within the received count.', evidence));
      return row;
    }
    const expected = ordered * (orderPack || 1);
    const counted = received * (receivedPack || 1);
    const damage = damaged === null ? null : damaged * (receivedPack || 1);
    if (damage === null) findings.push(finding(`condition-${index}`, 'unverified', item,
      'Damage was left blank in the receiving row.', 'Check condition and enter the damaged count, including zero when confirmed.', evidence));
    const result = { item, evidence, unit: converts ? baseUnit : orderUnit, ordered: expected, received: counted, damaged: damage, ...quantities(expected, counted, damage) };
    if (result.shortage || result.excess || damage) {
      const checked = `${counted} received − ${expected} ordered = ${result.difference} ${result.unit}. Damage within received: ${damage ?? 'unknown'}.`;
      findings.push({ ...finding(`difference-${index}`, 'conflicting', item, checked,
        'Ask the supplier to reconcile the discrepancy or replace damaged units.', evidence), calculation: checked });
    }
    return { ...result, id: row.id };
  });
  const documents = summarize(reconciled);
  return { findings, output: { rows: reconciled, ...documents }, draft: documents.supplierMessage };
}

function quantities(ordered, received, damaged) {
  return { difference: received - ordered, shortage: Math.max(ordered - received, 0),
    excess: Math.max(received - ordered, 0), undamaged: damaged === null ? null : received - damaged };
}
