import { useState } from 'react';
import {
  ArrowRight,
  Backpack,
  CalendarPlus,
  Check,
  Receipt,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { AppTab, ToolkitSubTab } from '../../data/tripData';
import { useTripStore } from '../../lib/store';
import type { AssistantAction } from '../../lib/tripAssistantApi';
import type { JapaneseSpeechState } from '../toolkit/useJapaneseSpeech';

interface AssistantActionChipProps {
  action: AssistantAction;
  actionKey: string;
  speech: JapaneseSpeechState;
  onNavigateTab: (tab: AppTab, subTab?: ToolkitSubTab) => void;
  onCloseDrawer: () => void;
}

export function AssistantActionChip({
  action,
  actionKey,
  speech,
  onNavigateTab,
  onCloseDrawer,
}: AssistantActionChipProps) {
  const { addExpense, addDayNote, addPackingItem, setActiveDayId } = useTripStore();
  const [doneLabel, setDoneLabel] = useState<string | null>(null);

  const isSpeaking = action.type === 'speak_japanese' && speech.speakingId === actionKey;

  const handleClick = () => {
    if (doneLabel && action.type !== 'speak_japanese' && action.type !== 'navigate') {
      return;
    }

    switch (action.type) {
      case 'add_expense': {
        addExpense({
          title: action.title,
          amountJpy: action.amountJpy,
          category: action.category,
          paymentMethod: action.paymentMethod,
          spentDate: action.spentDate || new Date().toISOString().slice(0, 10),
          notes: action.notes,
        });
        setDoneLabel('Added to Expenses');
        break;
      }
      case 'add_day_note': {
        addDayNote({
          tripDay: action.tripDay,
          title: action.title,
          timeSlot: action.timeSlot,
          location: action.location,
          notes: action.notes,
        });
        setDoneLabel('Saved to Schedule');
        break;
      }
      case 'add_packing_item': {
        addPackingItem({
          title: action.title,
          category: action.category,
          weightG: action.weightG,
          bag: action.bag,
          isEssential: action.isEssential ?? false,
          note: action.note,
        });
        setDoneLabel('Added to Packing');
        break;
      }
      case 'navigate': {
        if (action.dayId) {
          setActiveDayId(action.dayId);
        }
        onNavigateTab(action.tab);
        onCloseDrawer();
        break;
      }
      case 'speak_japanese': {
        speech.speak(actionKey, action.japanese, 0.92);
        break;
      }
    }
  };

  if (doneLabel) {
    return (
      <span className="min-h-[44px] px-3.5 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-active)] text-xs font-medium text-[var(--text-primary)] inline-flex items-center gap-2">
        <Check
          className="w-3.5 h-3.5 shrink-0"
          strokeWidth={2.3}
          style={{ color: 'var(--accent-done)' }}
        />
        <span>{doneLabel}</span>
      </span>
    );
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      className={
        isSpeaking
          ? 'btn-primary !text-xs !px-3.5'
          : 'btn-secondary !text-xs !px-3.5'
      }
    >
      {action.type === 'add_expense' && (
        <Receipt className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" strokeWidth={1.9} />
      )}
      {action.type === 'add_day_note' && (
        <CalendarPlus className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" strokeWidth={1.9} />
      )}
      {action.type === 'add_packing_item' && (
        <Backpack className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" strokeWidth={1.9} />
      )}
      {action.type === 'navigate' && (
        <ArrowRight className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" strokeWidth={1.9} />
      )}
      {action.type === 'speak_japanese' &&
        (isSpeaking ? (
          <VolumeX className="w-3.5 h-3.5 shrink-0" strokeWidth={1.9} />
        ) : (
          <Volume2 className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" strokeWidth={1.9} />
        ))}
      <span className="truncate max-w-[260px]">
        {isSpeaking ? 'Stop audio' : action.label}
      </span>
    </button>
  );
}
