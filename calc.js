const Calc = (() => {
  'use strict';

  function plan(s, month) {
    const key = Object.keys(s.plans ?? {}).filter(k => k <= month).sort().pop();
    const current = s.plans?.[key];
    return { noah: 0, hojung: 0, save: 0, loan: 0, ...current, bills: current?.bills ?? [] };
  }

  // Use UTC for calendar arithmetic only. The caller supplies today's local date.
  function calendar(month) {
    const [year, number] = month.split('-').map(Number);
    const length = new Date(Date.UTC(year, number, 0)).getUTCDate();
    const startDay = new Date(Date.UTC(year, number - 1, 1)).getUTCDay();
    const date = n => month + '-' + String(n).padStart(2, '0');
    const weeks = [];
    for (let first = 1; first <= length;) {
      const last = Math.min(first + 6 - ((startDay + first - 1) % 7), length);
      weeks.push({ start: date(first), end: date(last), spent: 0 });
      first = last + 1;
    }
    return { length, weeks, end: date(length) };
  }

  function billMode(b) {
    if (b.mode) return b.mode;
    return b.amount == null || ['전기세','수도세'].includes(b.category) ? 'variable' : 'flat';
  }

  // Link older records without a schedule only when the utility or name is unambiguous.
  function billPayments(s, month, bills, through) {
    const rows = s.tx.filter(t=>t.type==='fixed' && t.date.slice(0,7)===month && (!through || t.date<=through));
    const linked = new Map(rows.filter(t=>t.bill).map(t=>[t.bill,t]));
    const possible = new Map();
    for (const t of rows) {
      if (t.bill || t.standalone || !t.category) continue;
      let matches = bills.filter(b=>b.category===t.category);
      const named = t.memo ? matches.filter(b=>b.name===t.memo) : [];
      if (named.length) matches=named;
      else if (!['전기세','수도세'].includes(t.category)) continue;
      if (matches.length!==1) continue;
      const id=matches[0].id;
      possible.set(id,possible.has(id)?null:t);
    }
    for (const [id,t] of possible) if (t&&!linked.has(id)) linked.set(id,t);
    return linked;
  }

  function billSchedule(s, month, day) {
    const bills = plan(s,month).bills;
    const prev = new Date(month+'-01T00:00:00Z');
    prev.setUTCMonth(prev.getUTCMonth()-1);
    const lastMonth = prev.toISOString().slice(0,7);
    const lastBills = plan(s,lastMonth).bills;
    const previous = billPayments(s,lastMonth,lastBills.length?lastBills:bills,day);
    const current = billPayments(s,month,bills);
    return bills.map(b=>{
      const mode = billMode(b);
      const prior = previous.get(b.id)?.amount ?? null;
      const provision = mode==='flat' ? b.amount : prior ?? s.billSeeds?.[month]?.[b.id] ?? null;
      return {...b,mode,prior,provision,entry:current.get(b.id)};
    });
  }


  function compute(s, month, day) {
    const p = plan(s, month);
    const { length, weeks, end } = calendar(month);
    const cutoff = day < end ? day : end;
    const cards = new Set(s.accounts.filter(a => a.kind === 'card').map(a => a.id));
    const balances = Object.fromEntries(s.accounts.map(a => [a.id, 0]));
    const schedule = billSchedule(s,month,day);
    const checks = { Noah: 0, Hojung: 0 };
    let discount = 0, income = 0, fixed = 0, variable = 0, paid = 0, saving = 0, loan = 0, extra = 0, misc = 0;

    for (const t of s.tx) {
      if (t.date > cutoff) continue;
      const { type, amount, account, category } = t;
      const expense = type === 'fixed' || type === 'expense';
      const charge = (expense || type==="purchase") && cards.has(account);
      balances[account] += (type === 'income' || charge) ? amount : -amount;
      if (type === 'transfer' || (type === 'saving' && t.to)) balances[t.to] += amount;
      if (type === 'purchase') balances[t.to] += t.face;
      if (t.tender != null && t.to) {
        const change = t.tender - amount;
        balances[account] -= change;
        balances[t.to] += change;
      }
      if (type === 'payment') balances[t.to] -= amount;

      if (t.date.slice(0, 7) !== month) continue;
      switch (type) {
        case 'expense':
          variable += amount;
          weeks.find(w => t.date <= w.end).spent += amount;
          break;
        case 'fixed':
          fixed += amount;
          break;
        case 'income':
          income += amount;
          if (category === 'Noah' || category === 'Hojung') {
            checks[category]++;
            // Do not classify unconfigured pay or an entire third check as overtime.
            if (t.base > 0) extra += Math.max(0, amount - t.base);
          } else {
            misc += amount;
          }
          break;
        case 'purchase': {
          const benefit = t.face - amount;
          discount += benefit;
          income += benefit;
          misc += benefit;
          break;
        }
        case 'payment': paid += amount; break;
        case 'saving': saving += amount; break;
        case 'loan': loan += amount; break;
      }
    }

    const expense = fixed + variable;
    const expected = p.minimum ?? (2 * p.noah + 2 * p.hojung);
    const remaining = Math.max(0, 2 - checks.Noah) * p.noah +
                      Math.max(0, 2 - checks.Hojung) * p.hojung;
    const finalized = day > end || s.incomeClosed?.[month] === true;
    const planned = finalized ? income : p.minimum == null
      ? income + remaining : Math.max(income - misc, p.minimum) + misc;
    const unpaid = schedule.filter(b => !b.entry || b.entry.date > cutoff);
    const pending = unpaid.reduce((sum, b) => sum + (b.provision ?? 0), 0);
    const budget = planned - fixed - pending - Math.max(saving, p.save) - Math.max(loan, p.loan);

    // Round cumulative day shares, so the final week always settles the last cent.
    const absolute = Math.abs(budget);
    const perDay = Math.floor(absolute / length);
    const remainder = absolute % length;
    let allocated = 0, spent = 0, week = null;
    for (const w of weeks) {
      const days = Number(w.end.slice(-2));
      const cumulative = Math.sign(budget) * (perDay * days + Math.round(remainder * days / length));
      w.allocation = cumulative - allocated || 0;
      allocated = cumulative;
      spent += w.spent;
      w.left = allocated - spent || 0;
      if (w.start <= cutoff && cutoff <= w.end) week = w;
    }
    // Reserve known bills and commitments. Only posted living expenses reduce the remainder.
    const closed = day > end;
    const scheduled = s.tx.filter(t => t.date > day && t.date.slice(0,7) === month);
    const stillDue = closed ? [] : unpaid.filter(b=>!b.entry);
    const sumFuture = (...kinds) => scheduled.reduce((n,t)=>n+(kinds.includes(t.type)?t.amount:0),0);
    const reserved = sumFuture('fixed') + stillDue.reduce((n,b)=>n+(b.provision??0),0);
    const unknown = stillDue.filter(b=>b.provision==null).length;
    const committed = saving + loan + sumFuture('saving','loan');
    const room = planned - fixed - reserved - variable - committed;
    const forecast = {closed,finalized,reserved,unknown,committed,room};
    return { discount, forecast, schedule, balances, income, expense, fixed, variable, paid, saving, loan,
      net: income - expense, extra, misc, expected, planned, pending, unpaid, budget, weeks, week };
  }

  // Progress is derived from posted entries. It never moves cash or reserves money.
  function goalProgress(s, day) {
    const g = s.goal;
    if (!g) return null;
    let done = g.opening;
    const excluded = new Set(g.exclude || []);
    for (const t of s.tx) {
      if (t.type !== g.type || t.date < g.start || t.date > day || excluded.has(t.id)) continue;
      done += g.type === 'loan' ? (t.principal ?? t.amount) : t.amount;
    }
    const remaining = Math.max(0, g.target - done);
    return {done,remaining,pct:Math.min(100,100*done/g.target),complete:remaining===0};
  }

  return { plan, compute, goalProgress, billMode, billSchedule };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = Calc;
