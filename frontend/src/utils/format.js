// Chhote helper functions jo kai pages me kaam aate hain

export const formatINR = (n) => '₹' + n.toLocaleString('en-IN');

// Date ko "YYYY-MM-DD" text me badalta hai (input type="date" yahi format leta hai)
const toISO = (d) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

export const todayISO = () => toISO(new Date());

export const addDaysISO = (iso, n) => {
  const d = new Date(iso + 'T00:00:00');
  d.setDate(d.getDate() + n);
  return toISO(d);
};

// "2026-11-05" -> "5 Nov 2026" (add = kitne din aage ki date chahiye)
export const fmtDate = (iso, add = 0) =>
  new Date(addDaysISO(iso, add) + 'T00:00:00').toLocaleDateString('en-IN', {
    day: 'numeric', month: 'short', year: 'numeric',
  });