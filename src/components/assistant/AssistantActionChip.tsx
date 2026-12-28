import { useState } from 'react';
import {
  ArrowRight,
  Backpack,
  CalendarPlus,
  Check,
  CheckCheck,
  CheckSquare,
  MessageCircle,
  Plane,
  Receipt,
  Undo2,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { AppTab, ToolkitSubTab } from '../../data/tripData';
import { useTripStore, type ProfileState } from '../../lib/store';
import type { AssistantAction } from '../../lib/tripAssistantApi';
import type { JapaneseSpeechState } from '../toolkit/useJapaneseSpeech';

export function isMutatingAssistantAction(action: AssistantAction): boolean {
  return (
    action.type === 'add_expense' ||
    action.type === 'add_day_note' ||
    action.type === 'add_packing_item' ||
    action.type === 'toggle_checklist_item' ||
    action.type === 'update_flights' ||
    action.type === 'post_group_message' ||
    action.type === 'create_group_split'
  );
}

type AppliedUndoRecord =
  | { type: 'add_expense'; createdId: string }
  | { type: 'add_day_note'; createdId: string }
  | { type: 'add_packing_item'; createdId: string }
  | { type: 'toggle_checklist_item'; itemKey: string; previousIsDone: boolean }
  | {
      type: 'update_flights';
      previous: Pick<
        ProfileState,
        'arrivalFlight' | 'arrivalTime' | 'departureFlight' | 'departureTime'
      >;
    }
  | { type: 'post_group_message'; createdId?: string }
  | { type: 'create_group_split'; createdId: string };

interface AppliedActionState {
  doneLabel: string;
  undo: AppliedUndoRecord;
}

interface ActionExecutorContext {
  addExpense: ReturnType<typeof useTripStore>['addExpense'];
  addDayNote: ReturnType<typeof useTripStore>['addDayNote'];
  addPackingItem: ReturnType<typeof useTripStore>['addPackingItem'];
  setChecklistItemDone: ReturnType<typeof useTripStore>['setChecklistItemDone'];
  updateProfile: ReturnType<typeof useTripStore>['updateProfile'];
  postCohortMessage: ReturnType<typeof useTripStore>['postCohortMessage'];
  addGroupSplit: ReturnType<typeof useTripStore>['addGroupSplit'];
  checklist: ReturnType<typeof useTripStore>['checklist'];
  profile: ReturnType<typeof useTripStore>['profile'];
}

async function runMutatingAction(
  action: AssistantAction,
  ctx: ActionExecutorContext
): Promise<AppliedActionState | null> {
  switch (action.type) {
    case 'add_expense': {
      const createdId = ctx.addExpense({
        title: action.title,
        amountJpy: action.amountJpy,
        category: action.category,
        paymentMethod: action.paymentMethod,
        spentDate: action.spentDate || new Date().toISOString().slice(0, 10),
        notes: action.notes,
      });
      return {
        doneLabel: 'Added to Expenses',
        undo: { type: 'add_expense', createdId },
      };
    }
    case 'add_day_note': {
      const createdId = ctx.addDayNote({
        tripDay: action.tripDay,
        title: action.title,
        timeSlot: action.timeSlot,
        location: action.location,
        notes: action.notes,
      });
      return {
        doneLabel: 'Saved to Schedule',
        undo: { type: 'add_day_note', createdId },
      };
    }
    case 'add_packing_item': {
      const createdId = ctx.addPackingItem({
        title: action.title,
        category: action.category,
        weightG: action.weightG,
        bag: action.bag,
        isEssential: action.isEssential ?? false,
        note: action.note,
      });
      return {
        doneLabel: 'Added to Packing',
        undo: { type: 'add_packing_item', createdId },
      };
    }
    case 'toggle_checklist_item': {
      const existing = ctx.checklist.find((item) => item.itemKey === action.itemKey);
      const previousIsDone = existing ? existing.isDone : false;
      ctx.setChecklistItemDone(action.itemKey, action.isDone);
      return {
        doneLabel: 'Updated',
        undo: {
          type: 'toggle_checklist_item',
          itemKey: action.itemKey,
          previousIsDone,
        },
      };
    }
    case 'update_flights': {
      const previous = {
        arrivalFlight: ctx.profile.arrivalFlight,
        arrivalTime: ctx.profile.arrivalTime,
        departureFlight: ctx.profile.departureFlight,
        departureTime: ctx.profile.departureTime,
      };
      const patch: Partial<ProfileState> = {};
      if (action.arrivalFlight !== undefined) patch.arrivalFlight = action.arrivalFlight;
      if (action.arrivalTime !== undefined) patch.arrivalTime = action.arrivalTime;
      if (action.departureFlight !== undefined) {
        patch.departureFlight = action.departureFlight;
      }
      if (action.departureTime !== undefined) patch.departureTime = action.departureTime;
      await ctx.updateProfile(patch);
      return {
        doneLabel: 'Flights saved',
        undo: { type: 'update_flights', previous },
      };
    }
    case 'post_group_message': {
      const res = await ctx.postCohortMessage({
        authorName: ctx.profile.displayName || 'CIT-U Student',
        tag: action.tag,
        body: action.body,
        flightInfo: action.flightInfo,
      });
      return {
        doneLabel: 'Posted to Group',
        undo: { type: 'post_group_message', createdId: res.id },
      };
    }
    case 'create_group_split': {
      const createdId = ctx.addGroupSplit({
        title: action.title,
        paidByName: action.paidByName || ctx.profile.displayName || 'CIT-U Student',
        amountJpy: action.amountJpy,
        participants: action.participants,
        spentDate: action.spentDate || new Date().toISOString().slice(0, 10),
        notes: action.notes,
      });
      return {
        doneLabel: 'Added to Group Splitwise',
        undo: { type: 'create_group_split', createdId },
      };
    }
    default:
      return null;
  }
}

interface AssistantActionChipProps {
  action: AssistantAction;
  actionKey: string;
  speech: JapaneseSpeechState;
  onNavigateTab: (tab: AppTab, subTab?: ToolkitSubTab) => void;
  onCloseDrawer: () => void;
  controlledDoneLabel?: string | null;
  busy?: boolean;
  onExecuteControlled?: () => void;
}

export function AssistantActionChip({
  action,
  actionKey,
  speech,
  onNavigateTab,
  onCloseDrawer,
  controlledDoneLabel,
  busy = false,
  onExecuteControlled,
}: AssistantActionChipProps) {
  const {
    addExpense,
    addDayNote,
    addPackingItem,
    setChecklistItemDone,
    updateProfile,
    postCohortMessage,
    addGroupSplit,
    setActiveDayId,
    checklist,
    profile,
  } = useTripStore();
  const [localDoneLabel, setLocalDoneLabel] = useState<string | null>(null);
  const [localBusy, setLocalBusy] = useState(false);

  const isControlled = controlledDoneLabel !== undefined;
  const doneLabel = isControlled ? controlledDoneLabel : localDoneLabel;
  const isBusy = busy || localBusy;
  const isSpeaking = action.type === 'speak_japanese' && speech.speakingId === actionKey;

  const handleClick = async () => {
    if (isBusy) return;
    if (doneLabel && action.type !== 'speak_japanese' && action.type !== 'navigate') {
      return;
    }

    if (action.type === 'navigate') {
      if (action.dayId) {
        setActiveDayId(action.dayId);
      }
      onNavigateTab(action.tab);
      onCloseDrawer();
      return;
    }

    if (action.type === 'speak_japanese') {
      speech.speak(actionKey, action.japanese, 0.92);
      return;
    }

    if (onExecuteControlled) {
      onExecuteControlled();
      return;
    }

    setLocalBusy(true);
    try {
      const result = await runMutatingAction(action, {
        addExpense,
        addDayNote,
        addPackingItem,
        setChecklistItemDone,
        updateProfile,
        postCohortMessage,
        addGroupSplit,
        checklist,
        profile,
      });
      if (result) {
        setLocalDoneLabel(result.doneLabel);
      }
    } finally {
      setLocalBusy(false);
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
      disabled={isBusy}
      onClick={() => void handleClick()}
      className={
        isSpeaking
          ? 'btn-primary !text-xs !px-3.5 disabled:opacity-60'
          : 'btn-secondary !text-xs !px-3.5 disabled:opacity-60'
      }
    >
      {action.type === 'add_expense' && (
        <Receipt className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" strokeWidth={1.9} />
      )}
      {action.type === 'add_day_note' && (
        <CalendarPlus
          className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0"
          strokeWidth={1.9}
        />
      )}
      {action.type === 'add_packing_item' && (
        <Backpack className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" strokeWidth={1.9} />
      )}
      {action.type === 'toggle_checklist_item' && (
        <CheckSquare
          className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0"
          strokeWidth={1.9}
        />
      )}
      {action.type === 'update_flights' && (
        <Plane className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" strokeWidth={1.9} />
      )}
      {action.type === 'post_group_message' && (
        <MessageCircle
          className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0"
          strokeWidth={1.9}
        />
      )}
      {action.type === 'create_group_split' && (
        <Users className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" strokeWidth={1.9} />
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

interface AssistantActionGroupProps {
  messageId: string;
  actions: AssistantAction[];
  speech: JapaneseSpeechState;
  onNavigateTab: (tab: AppTab, subTab?: ToolkitSubTab) => void;
  onCloseDrawer: () => void;
}

export function AssistantActionGroup({
  messageId,
  actions,
  speech,
  onNavigateTab,
  onCloseDrawer,
}: AssistantActionGroupProps) {
  const {
    addExpense,
    deleteExpense,
    addDayNote,
    deleteDayNote,
    addPackingItem,
    deletePackingItem,
    setChecklistItemDone,
    updateProfile,
    postCohortMessage,
    deleteCohortMessage,
    addGroupSplit,
    deleteGroupSplit,
    checklist,
    profile,
  } = useTripStore();

  const [appliedMap, setAppliedMap] = useState<Record<number, AppliedActionState>>({});
  const [busyBatch, setBusyBatch] = useState(false);
  const [undoneNotice, setUndoneNotice] = useState(false);

  const mutatingIndices = actions
    .map((act, idx) => (isMutatingAssistantAction(act) ? idx : -1))
    .filter((idx) => idx !== -1);

  const hasMultiAction = mutatingIndices.length >= 2;
  const hasAnyMutating = mutatingIndices.length >= 1;
  const pendingIndices = mutatingIndices.filter((idx) => !appliedMap[idx]);
  const appliedIndices = mutatingIndices.filter((idx) => Boolean(appliedMap[idx]));

  const executeSingleIndex = async (idx: number) => {
    if (busyBatch || appliedMap[idx]) return;
    const action = actions[idx];
    if (!action || !isMutatingAssistantAction(action)) return;

    setBusyBatch(true);
    setUndoneNotice(false);
    try {
      const result = await runMutatingAction(action, {
        addExpense,
        addDayNote,
        addPackingItem,
        setChecklistItemDone,
        updateProfile,
        postCohortMessage,
        addGroupSplit,
        checklist,
        profile,
      });
      if (result) {
        setAppliedMap((prev) => ({ ...prev, [idx]: result }));
      }
    } finally {
      setBusyBatch(false);
    }
  };

  const handleApplyAll = async () => {
    if (busyBatch || pendingIndices.length === 0) return;

    setBusyBatch(true);
    setUndoneNotice(false);

    const ctx: ActionExecutorContext = {
      addExpense,
      addDayNote,
      addPackingItem,
      setChecklistItemDone,
      updateProfile,
      postCohortMessage,
      addGroupSplit,
      checklist,
      profile,
    };

    const nextEntries: Record<number, AppliedActionState> = {};
    try {
      for (const idx of pendingIndices) {
        const action = actions[idx];
        const result = await runMutatingAction(action, ctx);
        if (result) {
          nextEntries[idx] = result;
        }
      }
      if (Object.keys(nextEntries).length > 0) {
        setAppliedMap((prev) => ({ ...prev, ...nextEntries }));
      }
    } finally {
      setBusyBatch(false);
    }
  };

  const handleUndoAll = async () => {
    if (busyBatch || appliedIndices.length === 0) return;

    setBusyBatch(true);
    try {
      const toUndo = [...appliedIndices].reverse();
      for (const idx of toUndo) {
        const state = appliedMap[idx];
        if (!state) continue;
        const rec = state.undo;
        switch (rec.type) {
          case 'add_expense':
            deleteExpense(rec.createdId);
            break;
          case 'add_day_note':
            deleteDayNote(rec.createdId);
            break;
          case 'add_packing_item':
            deletePackingItem(rec.createdId);
            break;
          case 'toggle_checklist_item':
            setChecklistItemDone(rec.itemKey, rec.previousIsDone);
            break;
          case 'update_flights':
            await updateProfile(rec.previous);
            break;
          case 'post_group_message':
            if (rec.createdId) {
              await deleteCohortMessage(rec.createdId);
            }
            break;
          case 'create_group_split':
            deleteGroupSplit(rec.createdId);
            break;
        }
      }
      setAppliedMap({});
      setUndoneNotice(true);
      window.setTimeout(() => setUndoneNotice(false), 2400);
    } finally {
      setBusyBatch(false);
    }
  };

  return (
    <div className="space-y-2.5 w-full">
      {(hasMultiAction || appliedIndices.length > 0 || undoneNotice) && (
        <div className="flex flex-wrap items-center gap-2">
          {hasMultiAction && pendingIndices.length > 0 && (
            <button
              type="button"
              disabled={busyBatch}
              onClick={() => void handleApplyAll()}
              className="btn-primary !text-xs !px-4 disabled:opacity-60"
            >
              <CheckCheck className="w-4 h-4 shrink-0" strokeWidth={2.1} />
              <span>
                Apply All ({pendingIndices.length}{' '}
                {pendingIndices.length === 1 ? 'update' : 'updates'})
              </span>
            </button>
          )}

          {appliedIndices.length > 0 && (
            <button
              type="button"
              disabled={busyBatch}
              onClick={() => void handleUndoAll()}
              className="btn-secondary !text-xs !px-3.5 disabled:opacity-60"
            >
              <Undo2 className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" strokeWidth={2} />
              <span>Undo All</span>
            </button>
          )}

          {hasMultiAction && pendingIndices.length === 0 && appliedIndices.length > 0 && (
            <span className="text-xs text-[var(--text-muted)] inline-flex items-center gap-1.5">
              <Check
                className="w-3.5 h-3.5 shrink-0"
                strokeWidth={2.3}
                style={{ color: 'var(--accent-done)' }}
              />
              <span>All {appliedIndices.length} updates applied</span>
            </span>
          )}

          {undoneNotice && appliedIndices.length === 0 && (
            <span role="status" className="text-xs text-[var(--text-muted)]">
              {hasMultiAction ? 'All updates undone' : 'Update undone'}
            </span>
          )}
        </div>
      )}

      <div className="flex flex-wrap gap-2 w-full">
        {actions.map((act, idx) => {
          const isMutating = isMutatingAssistantAction(act);
          return (
            <AssistantActionChip
              key={`${messageId}-act-${idx}`}
              actionKey={`${messageId}-act-${idx}`}
              action={act}
              speech={speech}
              onNavigateTab={onNavigateTab}
              onCloseDrawer={onCloseDrawer}
              controlledDoneLabel={
                hasAnyMutating && isMutating
                  ? appliedMap[idx]?.doneLabel ?? null
                  : undefined
              }
              busy={hasAnyMutating && isMutating ? busyBatch : false}
              onExecuteControlled={
                hasAnyMutating && isMutating
                  ? () => void executeSingleIndex(idx)
                  : undefined
              }
            />
          );
        })}
      </div>
    </div>
  );
}
