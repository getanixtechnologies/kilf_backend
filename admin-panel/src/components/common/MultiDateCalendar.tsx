import { useState } from 'react';
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  parseISO,
  startOfMonth,
  startOfWeek,
  subMonths,
} from 'date-fns';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const day = (d: Date) => format(d, 'yyyy-MM-dd');

/**
 * Month calendar where each click toggles a day. Value is a sorted list of
 * YYYY-MM-DD strings (calendar days, no time zone).
 */
export function MultiDateCalendar({ value, onChange }: { value: string[]; onChange: (days: string[]) => void }) {
  const [month, setMonth] = useState(() => startOfMonth(value[0] ? parseISO(value[0]) : new Date()));
  const selected = new Set(value);
  const days = eachDayOfInterval({
    start: startOfWeek(startOfMonth(month), { weekStartsOn: 1 }),
    end: endOfWeek(endOfMonth(month), { weekStartsOn: 1 }),
  });
  const toggle = (d: string) => {
    const next = new Set(selected);
    if (next.has(d)) next.delete(d);
    else next.add(d);
    onChange([...next].sort());
  };
  const today = day(new Date());

  return (
    <div className="space-y-3">
      <div className="w-full max-w-xs rounded-lg border bg-card p-3">
        <div className="mb-2 flex items-center justify-between">
          <Button type="button" variant="ghost" size="icon" aria-label="Previous month" onClick={() => setMonth((m) => subMonths(m, 1))}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <p className="text-sm font-semibold" aria-live="polite">
            {format(month, 'MMMM yyyy')}
          </p>
          <Button type="button" variant="ghost" size="icon" aria-label="Next month" onClick={() => setMonth((m) => addMonths(m, 1))}>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-muted-foreground">
          {WEEKDAYS.map((w) => (
            <span key={w}>{w}</span>
          ))}
        </div>
        <div className="mt-1 grid grid-cols-7 gap-1" role="group" aria-label={`Valid dates, ${format(month, 'MMMM yyyy')}`}>
          {days.map((d) => {
            const key = day(d);
            const on = selected.has(key);
            const outside = !isSameMonth(d, month);
            return (
              <button
                key={key}
                type="button"
                onClick={() => toggle(key)}
                aria-pressed={on}
                aria-label={format(d, 'EEEE d MMMM yyyy')}
                className={cn(
                  'h-9 rounded-md text-sm tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  on ? 'bg-primary font-semibold text-primary-foreground hover:bg-primary/90' : 'hover:bg-accent',
                  outside && !on && 'text-muted-foreground/50',
                  key === today && !on && 'ring-1 ring-primary/40'
                )}
              >
                {format(d, 'd')}
              </button>
            );
          })}
        </div>
      </div>

      {value.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2">
          {value.map((d) => (
            <span key={d} className="inline-flex items-center gap-1 rounded-full bg-primary/10 py-1 pl-3 pr-1 text-xs font-medium text-primary">
              {format(parseISO(d), 'EEE d MMM yyyy')}
              <button
                type="button"
                onClick={() => toggle(d)}
                aria-label={`Remove ${format(parseISO(d), 'd MMMM yyyy')}`}
                className="rounded-full p-0.5 hover:bg-primary/20"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
          <Button type="button" variant="ghost" size="sm" onClick={() => onChange([])}>
            Clear all
          </Button>
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">No dates selected.</p>
      )}
    </div>
  );
}
