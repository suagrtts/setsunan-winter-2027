import { useState, type FormEvent } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Plus, Trash2 } from 'lucide-react';
import { useTripStore } from '../../lib/store';

interface DayNotesSectionProps {
  tripDayIso: string;
  dayShortLabel: string;
}

export function DayNotesSection({
  tripDayIso,
  dayShortLabel,
}: DayNotesSectionProps) {
  const prefersReducedMotion = useReducedMotion();
  const { dayNotes, addDayNote, deleteDayNote, user, isCloudEnabled } =
    useTripStore();

  const [isComposerOpen, setIsComposerOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [timeSlot, setTimeSlot] = useState('');
  const [location, setLocation] = useState('');
  const [notes, setNotes] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const notesForDay = dayNotes.filter((n) => n.tripDay === tripDayIso);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setErrorMsg('Enter a title for this reminder or stop.');
      return;
    }
    addDayNote({
      tripDay: tripDayIso,
      title: title.trim(),
      timeSlot: timeSlot.trim(),
      location: location.trim(),
      notes: notes.trim(),
    });
    setTitle('');
    setTimeSlot('');
    setLocation('');
    setNotes('');
    setErrorMsg(null);
    setIsComposerOpen(false);
  };

  return (
    <section
      aria-labelledby="personal-day-notes-heading"
      className="surface-card p-6 space-y-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-0.5">
          <h3
            id="personal-day-notes-heading"
            className="text-base font-semibold text-[var(--text-primary)]"
          >
            Notes for {dayShortLabel}
          </h3>
          <p className="text-xs text-[var(--text-muted)]">
            <span className="font-mono-data tabular-nums">{notesForDay.length}</span>{' '}
            {notesForDay.length === 1 ? 'note' : 'notes'} ·{' '}
            {user && isCloudEnabled ? 'Synced to account' : 'Saved on this device'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setIsComposerOpen((prev) => !prev);
            setErrorMsg(null);
          }}
          className="btn-secondary shrink-0"
          aria-expanded={isComposerOpen}
        >
          <Plus
            className={`w-4 h-4 transition-transform duration-150 ${
              isComposerOpen ? 'rotate-45' : ''
            }`}
            strokeWidth={2}
          />
          {isComposerOpen ? 'Close' : 'Add Note'}
        </button>
      </div>

      {/* Add Note Form */}
      <AnimatePresence initial={false}>
        {isComposerOpen && (
          <motion.form
            onSubmit={handleSubmit}
            initial={prefersReducedMotion ? false : { opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <div className="surface-subtle p-4 space-y-3">
              <div className="space-y-1.5">
                <label
                  htmlFor={`note-title-${tripDayIso}`}
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Stop, restaurant, or reminder *
                </label>
                <input
                  id={`note-title-${tripDayIso}`}
                  type="text"
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder="e.g. Ichiran Ramen or Meet CIT-U lobby"
                  className="input-field"
                  maxLength={90}
                />
                {errorMsg && (
                  <p className="text-xs font-medium text-[var(--accent-urgent)]">
                    {errorMsg}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label
                    htmlFor={`note-time-${tripDayIso}`}
                    className="block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Time (optional)
                  </label>
                  <input
                    id={`note-time-${tripDayIso}`}
                    type="text"
                    value={timeSlot}
                    onChange={(e) => setTimeSlot(e.target.value)}
                    placeholder="18:30"
                    className="input-field font-mono-data"
                    maxLength={24}
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor={`note-loc-${tripDayIso}`}
                    className="block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Location (optional)
                  </label>
                  <input
                    id={`note-loc-${tripDayIso}`}
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="Dotonbori / Noe Exit 1"
                    className="input-field"
                    maxLength={60}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor={`note-body-${tripDayIso}`}
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Details (optional)
                </label>
                <textarea
                  id={`note-body-${tripDayIso}`}
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Budget note, friend's request, or store hours"
                  className="input-field py-2.5 resize-y"
                  maxLength={280}
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setIsComposerOpen(false)}
                  className="btn-ghost"
                >
                  Cancel
                </button>
                <button type="submit" className="btn-primary">
                  Save Day Note
                </button>
              </div>
            </div>
          </motion.form>
        )}
      </AnimatePresence>

      {/* Saved Notes List */}
      {notesForDay.length === 0 ? (
        <p className="text-sm text-[var(--text-muted)] pt-1">
          No notes saved for {dayShortLabel}. Add custom restaurants, meetup times, or reminders above.
        </p>
      ) : (
        <ul className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
          <AnimatePresence initial={false}>
            {notesForDay.map((note) => (
              <motion.li
                key={note.id}
                layout={!prefersReducedMotion}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0 }}
                transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                className="py-3.5 first:pt-3 last:pb-0 flex items-start justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="font-medium text-sm text-[var(--text-primary)] break-words">
                    {note.title}
                  </div>
                  {(note.timeSlot || note.location) && (
                    <div className="text-xs text-[var(--text-muted)]">
                      {note.timeSlot && (
                        <span className="font-mono-data tabular-nums text-[var(--text-secondary)]">
                          {note.timeSlot}
                        </span>
                      )}
                      {note.timeSlot && note.location && ' · '}
                      {note.location && <span>{note.location}</span>}
                    </div>
                  )}
                  {note.notes && (
                    <p className="text-xs text-[var(--text-secondary)] leading-relaxed break-words">
                      {note.notes}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => deleteDayNote(note.id)}
                  aria-label={`Delete note ${note.title}`}
                  className="min-h-[44px] min-w-[44px] -mr-2 -mt-2 rounded-[8px] inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--accent-urgent)] hover:bg-[var(--bg-subtle)] transition-colors shrink-0 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" strokeWidth={1.9} />
                </button>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}
    </section>
  );
}
