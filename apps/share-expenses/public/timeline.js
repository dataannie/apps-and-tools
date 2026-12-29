/* Timeline filter: the expenses one person paid. An empty id means everyone. */
export const paidBy = (expenses, id) => (id ? expenses.filter(e => e.paidBy === id) : expenses);
