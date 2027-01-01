import React, { useMemo, useState } from 'react';
import {
  Building,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Edit2,
  FolderInput,
  Plus,
  Search,
  Sliders,
  Trash2,
  X,
} from 'lucide-react';
import {
  AppliancePhase,
  AppliancePreset,
  CategoryFactorConfig,
  FloorEntry,
  LoadCategory,
  RoomEntry,
  RoomLoadItem,
} from '../types/electrical';
import { getEffectiveConnectedWatts } from '../utils/loadAuditEngine';

interface LoadFloorRoomManagerProps {
  floors: FloorEntry[];
  rooms: RoomEntry[];
  allCategories: CategoryFactorConfig[];
  allPresets: AppliancePreset[];
  presetOverrides: Record<string, { watts: number; pf?: number }>;
  onAddFloor: (name: string) => void;
  onRenameFloor: (floorId: string, newName: string) => void;
  onDeleteFloor: (floorId: string, action: 'delete_rooms' | 'move_rooms', targetFloorName?: string) => void;
  onAddRoom: (floorName: string) => void;
  onUpdateRoom: (roomId: string, patch: Partial<RoomEntry>) => void;
  onDeleteRoom: (roomId: string) => void;
  onDuplicateRoom: (roomId: string) => void;
  onMoveRoom: (roomId: string, targetFloorName: string) => void;
  onCopyAppliances: (sourceRoomId: string, targetRoomId: string) => void;
  onAddItemToRoom: (roomId: string, item: RoomLoadItem) => void;
  onUpdateItem: (roomId: string, itemId: string, patch: Partial<RoomLoadItem>) => void;
  onDuplicateItem: (roomId: string, itemId: string) => void;
  onDeleteItem: (roomId: string, itemId: string) => void;
}

export function LoadFloorRoomManager({
  floors,
  rooms,
  allCategories,
  allPresets,
  presetOverrides,
  onAddFloor,
  onRenameFloor,
  onDeleteFloor,
  onAddRoom,
  onUpdateRoom,
  onDeleteRoom,
  onDuplicateRoom,
  onMoveRoom,
  onCopyAppliances,
  onAddItemToRoom,
  onUpdateItem,
  onDuplicateItem,
  onDeleteItem,
}: LoadFloorRoomManagerProps) {
  const [newFloorName, setNewFloorName] = useState('');
  const [editingFloorId, setEditingFloorId] = useState<string | null>(null);
  const [floorNameDraft, setFloorNameDraft] = useState('');
  const [deletingFloorId, setDeletingFloorId] = useState<string | null>(null);
  const [moveTargetFloor, setMoveTargetFloor] = useState<string>('');
  const [collapsedFloors, setCollapsedFloors] = useState<Record<string, boolean>>({});

  // Room-level UI states (confirmations, copy-to-room, appliance search, custom item draft, advanced toggle)
  const [confirmDeleteRoomId, setConfirmDeleteRoomId] = useState<string | null>(null);
  const [copyFromRoomId, setCopyFromRoomId] = useState<string | null>(null);
  const [copyTargetRoomId, setCopyTargetRoomId] = useState<string>('');
  const [copyFeedbackRoomId, setCopyFeedbackRoomId] = useState<string | null>(null);

  const [presetSearchByRoom, setPresetSearchByRoom] = useState<Record<string, string>>({});
  const [selectedPresetByRoom, setSelectedPresetByRoom] = useState<Record<string, string>>({});
  const [expandedAdvItemId, setExpandedAdvItemId] = useState<string | null>(null);
  const [customDraftByRoom, setCustomDraftByRoom] = useState<
    Record<
      string,
      {
        name: string;
        category: LoadCategory;
        watts: string;
        pf: string;
        qty: string;
        phase: AppliancePhase;
        voltageV: string;
        efficiencyPercent: string;
        dfOverride: string;
      }
    >
  >({});
  const [customErrByRoom, setCustomErrByRoom] = useState<Record<string, string>>({});

  // Ensure every room's floor appears in floor list
  const effectiveFloors = useMemo(() => {
    const names = new Set(floors.map((f) => f.name));
    const extras: FloorEntry[] = [];
    for (const r of rooms) {
      const fn = r.floor?.trim() || 'Ground Floor';
      if (!names.has(fn)) {
        names.add(fn);
        extras.push({ id: `auto_fl_${fn}`, name: fn });
      }
    }
    return [...floors, ...extras];
  }, [floors, rooms]);

  const liveTotalWatts = useMemo(
    () =>
      rooms.reduce(
        (sum, r) => sum + r.items.reduce((s, i) => s + getEffectiveConnectedWatts(i), 0),
        0
      ),
    [rooms]
  );

  const handleCreateFloor = () => {
    const trimmed = newFloorName.trim();
    if (!trimmed) return;
    if (effectiveFloors.some((f) => f.name.toLowerCase() === trimmed.toLowerCase())) {
      return;
    }
    onAddFloor(trimmed);
    setNewFloorName('');
  };

  const getFilteredPresets = (roomId: string) => {
    const q = (presetSearchByRoom[roomId] || '').trim().toLowerCase();
    if (!q) return allPresets;
    return allPresets.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.bnName.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
    );
  };

  const handleQuickAddPreset = (room: RoomEntry) => {
    const filtered = getFilteredPresets(room.id);
    const chosenId = selectedPresetByRoom[room.id] || filtered[0]?.id || allPresets[0]?.id;
    const preset = allPresets.find((p) => p.id === chosenId) ?? filtered[0] ?? allPresets[0];
    if (!preset) return;

    const override = presetOverrides[preset.id];
    const watts = override?.watts ?? preset.defaultWatts;
    const pf = override?.pf ?? preset.defaultPF;
    const defaultPhase: AppliancePhase =
      preset.defaultPhase ??
      (preset.category === 'Lift' || (preset.category === 'Emergency / Fire' && watts >= 3000)
        ? '3-Phase'
        : room.defaultPhase ?? 'R');

    onAddItemToRoom(room.id, {
      id: `item_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      presetId: preset.id,
      name: preset.name,
      category: preset.category,
      watts,
      pf,
      qty: 1,
      phase: defaultPhase,
    });
  };

  const handleAddCustom = (room: RoomEntry) => {
    const draft = customDraftByRoom[room.id] ?? {
      name: '',
      category: allCategories[0]?.category ?? 'Appliances',
      watts: '',
      pf: '0.85',
      qty: '1',
      phase: (room.defaultPhase ?? 'R') as AppliancePhase,
      voltageV: '',
      efficiencyPercent: '',
      dfOverride: '',
    };

    const w = parseFloat(draft.watts);
    const q = parseInt(draft.qty || '1', 10);
    const pf = parseFloat(draft.pf || '0.85');
    const eff = draft.efficiencyPercent ? parseFloat(draft.efficiencyPercent) : undefined;
    const volt = draft.voltageV ? parseFloat(draft.voltageV) : undefined;
    const dfo = draft.dfOverride ? parseFloat(draft.dfOverride) : null;

    if (!draft.name.trim() || isNaN(w) || w <= 0 || isNaN(q) || q <= 0 || isNaN(pf) || pf < 0.1 || pf > 1) {
      setCustomErrByRoom((prev) => ({
        ...prev,
        [room.id]: 'Enter valid Appliance Name, Watts (>0), Qty (≥1), and PF (0.1–1.0).',
      }));
      return;
    }
    if (eff !== undefined && (isNaN(eff) || eff <= 10 || eff > 100)) {
      setCustomErrByRoom((prev) => ({ ...prev, [room.id]: 'Efficiency must be between 10% and 100%.' }));
      return;
    }
    if (dfo !== null && (isNaN(dfo) || dfo <= 0 || dfo > 1)) {
      setCustomErrByRoom((prev) => ({ ...prev, [room.id]: 'DF Override must be between 0.05 and 1.00.' }));
      return;
    }

    setCustomErrByRoom((prev) => ({ ...prev, [room.id]: '' }));
    onAddItemToRoom(room.id, {
      id: `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      presetId: 'custom',
      name: draft.name.trim(),
      category: draft.category,
      watts: w,
      pf,
      qty: q,
      phase: draft.phase,
      voltageV: volt && volt > 0 ? volt : undefined,
      efficiencyPercent: eff,
      dfOverride: dfo,
    });

    setCustomDraftByRoom((prev) => ({
      ...prev,
      [room.id]: {
        name: '',
        category: draft.category,
        watts: '',
        pf: '0.85',
        qty: '1',
        phase: (room.defaultPhase ?? 'R') as AppliancePhase,
        voltageV: '',
        efficiencyPercent: '',
        dfOverride: '',
      },
    }));
  };

  return (
    <div className="space-y-4">
      {/* Top Bar: Floors Summary + Add New Floor */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
        <div>
          <h2 className="text-base font-bold text-[#0B1F3A] dark:text-white flex items-center gap-2">
            <Building className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <span>
              Floor & Room-Wise Load Schedule ({effectiveFloors.length} Floors · {rooms.length} Rooms)
            </span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-num">
            Live Connected Load: {Math.round(liveTotalWatts).toLocaleString()} W (
            {(liveTotalWatts / 1000).toFixed(3)} kW) — Calculations update automatically
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={newFloorName}
            onChange={(e) => setNewFloorName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleCreateFloor();
              }
            }}
            placeholder="New floor (e.g. 3rd Floor, Roof)"
            aria-label="New floor name"
            className="h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-slate-100 w-52"
          />
          <button
            type="button"
            onClick={handleCreateFloor}
            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#0B1F3A] dark:bg-amber-500 text-white dark:text-slate-950 text-xs font-bold flex items-center gap-1.5 hover:opacity-95 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Floor</span>
          </button>
        </div>
      </div>

      {/* Floor Groups */}
      <div className="space-y-4">
        {effectiveFloors.map((floor) => {
          const floorRooms = rooms.filter((r) => (r.floor?.trim() || 'Ground Floor') === floor.name);
          const floorWatts = floorRooms.reduce(
            (sum, r) => sum + r.items.reduce((s, i) => s + getEffectiveConnectedWatts(i), 0),
            0
          );
          const isCollapsed = !!collapsedFloors[floor.id];
          const isEditingFloor = editingFloorId === floor.id;
          const isDeletingFloor = deletingFloorId === floor.id;
          const otherFloors = effectiveFloors.filter((f) => f.id !== floor.id);

          return (
            <div
              key={floor.id}
              className="rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900/70 overflow-hidden shadow-sm"
            >
              {/* Floor Header */}
              <div className="px-4 py-3 bg-[#0B1F3A]/[0.04] dark:bg-slate-800/80 border-b border-slate-200/80 dark:border-slate-700/70 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() =>
                      setCollapsedFloors((prev) => ({ ...prev, [floor.id]: !prev[floor.id] }))
                    }
                    aria-label={isCollapsed ? `Expand ${floor.name}` : `Collapse ${floor.name}`}
                    className="w-8 h-8 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer shrink-0"
                  >
                    {isCollapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
                  </button>

                  {isEditingFloor ? (
                    <div className="flex items-center gap-1.5 flex-1 max-w-sm">
                      <input
                        type="text"
                        value={floorNameDraft}
                        onChange={(e) => setFloorNameDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            if (floorNameDraft.trim()) onRenameFloor(floor.id, floorNameDraft.trim());
                            setEditingFloorId(null);
                          }
                        }}
                        aria-label="Edit floor name"
                        className="flex-1 h-9 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-amber-500 text-sm font-semibold text-slate-900 dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (floorNameDraft.trim()) onRenameFloor(floor.id, floorNameDraft.trim());
                          setEditingFloorId(null);
                        }}
                        aria-label="Save floor name"
                        className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center cursor-pointer"
                      >
                        <Check className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingFloorId(null)}
                        aria-label="Cancel edit floor"
                        className="w-8 h-8 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <div className="min-w-0">
                      <h3 className="text-sm sm:text-base font-bold text-[#0B1F3A] dark:text-white truncate">
                        {floor.name}
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-num">
                        {floorRooms.length} room{floorRooms.length === 1 ? '' : 's'} ·{' '}
                        {Math.round(floorWatts).toLocaleString()} W ({(floorWatts / 1000).toFixed(3)} kW)
                      </p>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setCollapsedFloors((prev) => ({ ...prev, [floor.id]: false }));
                      onAddRoom(floor.name);
                    }}
                    className="min-h-[34px] px-3 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Room</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingFloorId(floor.id);
                      setFloorNameDraft(floor.name);
                    }}
                    aria-label={`Rename floor ${floor.name}`}
                    title="Edit Floor Name"
                    className="min-h-[34px] min-w-[34px] rounded-lg bg-slate-100 dark:bg-slate-700/70 hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  {effectiveFloors.length > 1 && (
                    <button
                      type="button"
                      onClick={() => {
                        setDeletingFloorId(isDeletingFloor ? null : floor.id);
                        setMoveTargetFloor(otherFloors[0]?.name ?? '');
                      }}
                      aria-label={`Delete floor ${floor.name}`}
                      title="Delete Floor"
                      className="min-h-[34px] min-w-[34px] rounded-lg bg-red-50 dark:bg-red-950/50 hover:bg-red-100 dark:hover:bg-red-900/60 text-red-600 dark:text-red-400 flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Inline Floor Delete Confirmation Panel (Move Rooms OR Delete All) */}
              {isDeletingFloor && (
                <div className="p-4 bg-red-50 dark:bg-red-950/35 border-b border-red-200 dark:border-red-800/70 space-y-3">
                  <p className="text-xs sm:text-sm font-bold text-red-900 dark:text-red-200">
                    Delete floor "{floor.name}"? ({floorRooms.length} room
                    {floorRooms.length === 1 ? '' : 's'} assigned)
                  </p>
                  {floorRooms.length > 0 && otherFloors.length > 0 ? (
                    <div className="flex flex-col sm:flex-row flex-wrap items-start sm:items-center gap-2.5">
                      <div className="flex items-center gap-2">
                        <label
                          htmlFor={`move-floor-select-${floor.id}`}
                          className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                        >
                          Move rooms to:
                        </label>
                        <select
                          id={`move-floor-select-${floor.id}`}
                          value={moveTargetFloor || otherFloors[0].name}
                          onChange={(e) => setMoveTargetFloor(e.target.value)}
                          className="h-9 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 text-xs font-semibold text-slate-900 dark:text-white"
                        >
                          {otherFloors.map((f) => (
                            <option key={f.id} value={f.name}>
                              {f.name}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteFloor(floor.id, 'move_rooms', moveTargetFloor || otherFloors[0].name);
                            setDeletingFloorId(null);
                          }}
                          className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#0B1F3A] dark:bg-amber-500 text-white dark:text-slate-950 text-xs font-bold cursor-pointer"
                        >
                          Move Rooms & Delete Floor
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          onDeleteFloor(floor.id, 'delete_rooms');
                          setDeletingFloorId(null);
                        }}
                        className="min-h-[36px] px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer"
                      >
                        Delete Floor + Rooms & Appliances
                      </button>

                      <button
                        type="button"
                        onClick={() => setDeletingFloorId(null)}
                        className="min-h-[36px] px-3 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-semibold cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteFloor(floor.id, 'delete_rooms');
                          setDeletingFloorId(null);
                        }}
                        className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer"
                      >
                        Confirm Delete Floor
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingFloorId(null)}
                        className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-semibold cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Rooms inside this Floor */}
              {!isCollapsed && (
                <div className="p-3 sm:p-4 space-y-4">
                  {floorRooms.length === 0 ? (
                    <div className="text-center py-5 text-xs text-slate-500 dark:text-slate-400">
                      No rooms on {floor.name} yet. Click <strong>"Add Room"</strong> above to add one.
                    </div>
                  ) : (
                    floorRooms.map((room) => {
                      const roomWatts = room.items.reduce(
                        (s, i) => s + getEffectiveConnectedWatts(i),
                        0
                      );
                      const filteredPresets = getFilteredPresets(room.id);
                      const customDraft = customDraftByRoom[room.id] ?? {
                        name: '',
                        category: allCategories[0]?.category ?? 'Appliances',
                        watts: '',
                        pf: '0.85',
                        qty: '1',
                        phase: (room.defaultPhase ?? 'R') as AppliancePhase,
                        voltageV: '',
                        efficiencyPercent: '',
                        dfOverride: '',
                      };
                      const otherRooms = rooms.filter((r) => r.id !== room.id);

                      return (
                        <div
                          key={room.id}
                          className="rounded-xl bg-slate-50/90 dark:bg-slate-800/45 border border-slate-200 dark:border-slate-700/80 p-3.5 sm:p-4 space-y-3.5"
                        >
                          {/* Room Header Row */}
                          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
                            <div className="flex flex-wrap items-center gap-2 flex-1">
                              <input
                                type="text"
                                value={room.name}
                                onChange={(e) => onUpdateRoom(room.id, { name: e.target.value })}
                                placeholder="Room Name"
                                aria-label={`Room name ${room.name}`}
                                className="flex-1 min-w-[180px] h-9 px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm font-bold text-slate-900 dark:text-white"
                              />

                              {effectiveFloors.length > 1 && (
                                <div className="flex items-center gap-1">
                                  <FolderInput className="w-3.5 h-3.5 text-slate-400" />
                                  <select
                                    value={room.floor}
                                    onChange={(e) => onMoveRoom(room.id, e.target.value)}
                                    aria-label={`Move ${room.name} to floor`}
                                    title="Move room to another floor"
                                    className="h-9 px-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-200"
                                  >
                                    {effectiveFloors.map((fl) => (
                                      <option key={fl.id} value={fl.name}>
                                        Floor: {fl.name}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center justify-between lg:justify-end gap-2">
                              <span className="text-xs sm:text-sm font-bold font-mono-num text-[#0B1F3A] dark:text-amber-400">
                                {Math.round(roomWatts).toLocaleString()} W ({(roomWatts / 1000).toFixed(3)} kW)
                              </span>

                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => onDuplicateRoom(room.id)}
                                  title="Duplicate Room"
                                  aria-label={`Duplicate room ${room.name}`}
                                  className="min-h-[34px] px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1 cursor-pointer"
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                  <span>Duplicate</span>
                                </button>

                                {otherRooms.length > 0 && room.items.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setCopyFromRoomId(copyFromRoomId === room.id ? null : room.id);
                                      setCopyTargetRoomId(otherRooms[0].id);
                                    }}
                                    title="Copy appliances to another room"
                                    className="min-h-[34px] px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                                  >
                                    Copy Loads
                                  </button>
                                )}

                                {rooms.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setConfirmDeleteRoomId(confirmDeleteRoomId === room.id ? null : room.id)
                                    }
                                    aria-label={`Delete room ${room.name}`}
                                    title="Delete Room"
                                    className="min-h-[34px] min-w-[34px] rounded-lg text-red-600 hover:bg-red-100 dark:text-red-400 dark:hover:bg-red-950/60 flex items-center justify-center cursor-pointer"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Inline Room Delete Confirmation */}
                          {confirmDeleteRoomId === room.id && (
                            <div className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                              <span className="font-semibold text-red-800 dark:text-red-200">
                                Delete "{room.name}" and its {room.items.length} appliance(s)?
                              </span>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    onDeleteRoom(room.id);
                                    setConfirmDeleteRoomId(null);
                                  }}
                                  className="px-3 py-1 rounded-lg bg-red-600 text-white font-bold cursor-pointer"
                                >
                                  Confirm Delete
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteRoomId(null)}
                                  className="px-3 py-1 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200 font-semibold cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          )}

                          {/* Inline Copy Appliances To Another Room Bar */}
                          {copyFromRoomId === room.id && otherRooms.length > 0 && (
                            <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 flex flex-wrap items-center gap-2 text-xs">
                              <span className="font-semibold text-amber-900 dark:text-amber-200">
                                Copy {room.items.length} appliance(s) into:
                              </span>
                              <select
                                value={copyTargetRoomId || otherRooms[0].id}
                                onChange={(e) => setCopyTargetRoomId(e.target.value)}
                                aria-label="Target room for copying appliances"
                                className="h-8 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                              >
                                {otherRooms.map((r) => (
                                  <option key={r.id} value={r.id}>
                                    {r.floor} — {r.name}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                onClick={() => {
                                  onCopyAppliances(room.id, copyTargetRoomId || otherRooms[0].id);
                                  setCopyFromRoomId(null);
                                  setCopyFeedbackRoomId(room.id);
                                  setTimeout(() => setCopyFeedbackRoomId(null), 2000);
                                }}
                                className="px-3 py-1 rounded-lg bg-[#0B1F3A] dark:bg-amber-500 text-white dark:text-slate-950 font-bold cursor-pointer"
                              >
                                Copy Now
                              </button>
                              <button
                                type="button"
                                onClick={() => setCopyFromRoomId(null)}
                                className="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          )}

                          {copyFeedbackRoomId === room.id && (
                            <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                              Appliances copied successfully to target room!
                            </p>
                          )}

                          {/* Searchable Preset Quick-Add Bar */}
                          <div className="grid grid-cols-1 md:grid-cols-12 gap-2">
                            <div className="md:col-span-4 relative">
                              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                              <input
                                type="text"
                                value={presetSearchByRoom[room.id] || ''}
                                onChange={(e) =>
                                  setPresetSearchByRoom((prev) => ({ ...prev, [room.id]: e.target.value }))
                                }
                                placeholder="Search appliance preset..."
                                aria-label={`Search appliance presets for ${room.name}`}
                                className="w-full h-9 pl-8 pr-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                              />
                            </div>

                            <select
                              value={selectedPresetByRoom[room.id] || filteredPresets[0]?.id || ''}
                              onChange={(e) =>
                                setSelectedPresetByRoom((prev) => ({ ...prev, [room.id]: e.target.value }))
                              }
                              aria-label={`Select appliance preset for ${room.name}`}
                              className="md:col-span-6 h-9 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                            >
                              {filteredPresets.length === 0 ? (
                                <option value="">No matching presets — use Custom Add below</option>
                              ) : (
                                filteredPresets.map((p) => {
                                  const w = presetOverrides[p.id]?.watts ?? p.defaultWatts;
                                  const pf = presetOverrides[p.id]?.pf ?? p.defaultPF;
                                  return (
                                    <option key={p.id} value={p.id}>
                                      [{p.category}] {p.name} ({w}W, PF {pf})
                                      {p.isCustom ? ' (Custom)' : ''}
                                    </option>
                                  );
                                })
                              )}
                            </select>

                            <button
                              type="button"
                              onClick={() => handleQuickAddPreset(room)}
                              disabled={filteredPresets.length === 0}
                              className="md:col-span-2 min-h-[36px] px-3 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Add Preset</span>
                            </button>
                          </div>

                          {/* Appliances Table */}
                          {room.items.length > 0 && (
                            <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
                              <table className="w-full text-xs">
                                <thead>
                                  <tr className="bg-slate-100 dark:bg-slate-800/90 text-slate-600 dark:text-slate-300 text-left">
                                    <th className="py-2 px-2.5 font-semibold">Appliance</th>
                                    <th className="py-2 px-2 font-semibold">Category</th>
                                    <th className="py-2 px-2 font-semibold text-right">Watt</th>
                                    <th className="py-2 px-2 font-semibold text-right">PF</th>
                                    <th className="py-2 px-2 font-semibold text-right">Qty</th>
                                    <th className="py-2 px-2 font-semibold text-right">Connected</th>
                                    <th className="py-2 px-2 font-semibold text-right">Actions</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                  {room.items.map((item) => {
                                    const effConnected = getEffectiveConnectedWatts(item);
                                    const isAdvOpen = expandedAdvItemId === item.id;
                                    const hasAdvValues =
                                      item.voltageV !== undefined ||
                                      item.efficiencyPercent !== undefined ||
                                      (item.dfOverride !== undefined && item.dfOverride !== null);

                                    return (
                                      <React.Fragment key={item.id}>
                                        <tr className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                                          <td className="py-1.5 px-2 min-w-[150px]">
                                            <input
                                              type="text"
                                              value={item.name}
                                              onChange={(e) =>
                                                onUpdateItem(room.id, item.id, { name: e.target.value })
                                              }
                                              aria-label="Appliance name"
                                              className="w-full h-8 px-2 rounded bg-transparent border border-transparent hover:border-slate-300 dark:hover:border-slate-600 focus:border-amber-500 focus:bg-white dark:focus:bg-slate-900 text-slate-900 dark:text-slate-100 font-medium"
                                            />
                                          </td>
                                          <td className="py-1.5 px-1.5 min-w-[125px]">
                                            <select
                                              value={item.category}
                                              onChange={(e) =>
                                                onUpdateItem(room.id, item.id, {
                                                  category: e.target.value as LoadCategory,
                                                })
                                              }
                                              aria-label={`${item.name} category`}
                                              className="w-full h-8 px-1.5 rounded bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-800 dark:text-slate-100"
                                            >
                                              {allCategories.map((c) => (
                                                <option key={c.category} value={c.category}>
                                                  {c.category}
                                                </option>
                                              ))}
                                            </select>
                                          </td>
                                          <td className="py-1.5 px-1.5 w-24">
                                            <input
                                              type="number"
                                              min={0}
                                              step="any"
                                              value={item.watts}
                                              onChange={(e) =>
                                                onUpdateItem(room.id, item.id, {
                                                  watts: Math.max(0, parseFloat(e.target.value) || 0),
                                                })
                                              }
                                              aria-label={`${item.name} watts`}
                                              className="w-full h-8 px-2 rounded bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-right font-mono-num text-slate-900 dark:text-slate-100"
                                            />
                                          </td>
                                          <td className="py-1.5 px-1.5 w-20">
                                            <input
                                              type="number"
                                              min={0.1}
                                              max={1}
                                              step={0.01}
                                              value={item.pf}
                                              onChange={(e) => {
                                                const v = parseFloat(e.target.value);
                                                onUpdateItem(room.id, item.id, {
                                                  pf: isNaN(v) ? 0.85 : Math.min(1, Math.max(0.1, v)),
                                                });
                                              }}
                                              aria-label={`${item.name} power factor`}
                                              className="w-full h-8 px-2 rounded bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-right font-mono-num text-slate-900 dark:text-slate-100"
                                            />
                                          </td>
                                          <td className="py-1.5 px-1.5 w-18">
                                            <input
                                              type="number"
                                              min={0}
                                              value={item.qty}
                                              onChange={(e) =>
                                                onUpdateItem(room.id, item.id, {
                                                  qty: Math.max(0, parseInt(e.target.value, 10) || 0),
                                                })
                                              }
                                              aria-label={`${item.name} quantity`}
                                              className="w-full h-8 px-1.5 rounded bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-right font-mono-num text-slate-900 dark:text-slate-100"
                                            />
                                          </td>
                                          <td className="py-1.5 px-2 text-right font-mono-num font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                                            {Math.round(effConnected).toLocaleString()} W
                                          </td>
                                          <td className="py-1.5 px-2 text-right whitespace-nowrap">
                                            <div className="inline-flex items-center gap-1">
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  setExpandedAdvItemId(isAdvOpen ? null : item.id)
                                                }
                                                title="Optional V, Efficiency %, DF Override"
                                                aria-label={`Advanced options for ${item.name}`}
                                                className={`w-7 h-7 rounded flex items-center justify-center cursor-pointer ${
                                                  hasAdvValues || isAdvOpen
                                                    ? 'bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300'
                                                    : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
                                                }`}
                                              >
                                                <Sliders className="w-3.5 h-3.5" />
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() => onDuplicateItem(room.id, item.id)}
                                                title="Duplicate Appliance"
                                                aria-label={`Duplicate ${item.name}`}
                                                className="w-7 h-7 rounded text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
                                              >
                                                <Copy className="w-3.5 h-3.5" />
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() => onDeleteItem(room.id, item.id)}
                                                title="Delete Appliance"
                                                aria-label={`Delete ${item.name}`}
                                                className="w-7 h-7 rounded text-red-500 hover:bg-red-50 dark:hover:bg-red-950/50 flex items-center justify-center cursor-pointer"
                                              >
                                                <Trash2 className="w-3.5 h-3.5" />
                                              </button>
                                            </div>
                                          </td>
                                        </tr>

                                        {/* Expandable Optional Voltage / Efficiency / DF Override Row */}
                                        {isAdvOpen && (
                                          <tr className="bg-amber-50/50 dark:bg-amber-950/15">
                                            <td colSpan={7} className="p-2.5">
                                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-[11px]">
                                                <label className="flex flex-col gap-1">
                                                  <span className="font-semibold text-slate-600 dark:text-slate-300">
                                                    Optional Voltage (V)
                                                  </span>
                                                  <input
                                                    type="number"
                                                    placeholder="Default 230V / 415V"
                                                    value={item.voltageV ?? ''}
                                                    onChange={(e) => {
                                                      const v = parseFloat(e.target.value);
                                                      onUpdateItem(room.id, item.id, {
                                                        voltageV: isNaN(v) || v <= 0 ? undefined : v,
                                                      });
                                                    }}
                                                    className="h-8 px-2 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-mono-num"
                                                  />
                                                </label>
                                                <label className="flex flex-col gap-1">
                                                  <span className="font-semibold text-slate-600 dark:text-slate-300">
                                                    Optional Efficiency % (Motors)
                                                  </span>
                                                  <input
                                                    type="number"
                                                    min={10}
                                                    max={100}
                                                    placeholder="100% (Rated Input W)"
                                                    value={item.efficiencyPercent ?? ''}
                                                    onChange={(e) => {
                                                      const v = parseFloat(e.target.value);
                                                      onUpdateItem(room.id, item.id, {
                                                        efficiencyPercent:
                                                          isNaN(v) || v <= 0 ? undefined : Math.min(100, v),
                                                      });
                                                    }}
                                                    className="h-8 px-2 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-mono-num"
                                                  />
                                                </label>
                                                <label className="flex flex-col gap-1">
                                                  <span className="font-semibold text-slate-600 dark:text-slate-300">
                                                    Optional DF Override (0.05–1.0)
                                                  </span>
                                                  <input
                                                    type="number"
                                                    min={0.05}
                                                    max={1}
                                                    step={0.05}
                                                    placeholder="Use Category DF"
                                                    value={item.dfOverride ?? ''}
                                                    onChange={(e) => {
                                                      const v = parseFloat(e.target.value);
                                                      onUpdateItem(room.id, item.id, {
                                                        dfOverride:
                                                          isNaN(v) || v <= 0
                                                            ? null
                                                            : Math.min(1, Math.max(0.05, v)),
                                                      });
                                                    }}
                                                    className="h-8 px-2 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-mono-num"
                                                  />
                                                </label>
                                              </div>
                                            </td>
                                          </tr>
                                        )}
                                      </React.Fragment>
                                    );
                                  })}
                                </tbody>
                              </table>
                            </div>
                          )}

                          {/* Add Custom Appliance Row */}
                          <div className="pt-2 border-t border-slate-200/70 dark:border-slate-700/60 space-y-2">
                            <p className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                              + Add Custom Appliance to {room.name}
                            </p>
                            <div className="grid grid-cols-2 sm:grid-cols-6 lg:grid-cols-12 gap-2">
                              <input
                                type="text"
                                placeholder="Appliance name"
                                value={customDraft.name}
                                onChange={(e) =>
                                  setCustomDraftByRoom((prev) => ({
                                    ...prev,
                                    [room.id]: { ...customDraft, name: e.target.value },
                                  }))
                                }
                                className="col-span-2 sm:col-span-3 lg:col-span-4 h-9 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                              />
                              <select
                                value={customDraft.category}
                                onChange={(e) =>
                                  setCustomDraftByRoom((prev) => ({
                                    ...prev,
                                    [room.id]: { ...customDraft, category: e.target.value as LoadCategory },
                                  }))
                                }
                                aria-label="Custom appliance category"
                                className="col-span-1 sm:col-span-3 lg:col-span-2 h-9 px-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                              >
                                {allCategories.map((c) => (
                                  <option key={c.category} value={c.category}>
                                    {c.category}
                                  </option>
                                ))}
                              </select>
                              <input
                                type="number"
                                placeholder="Watts"
                                value={customDraft.watts}
                                onChange={(e) =>
                                  setCustomDraftByRoom((prev) => ({
                                    ...prev,
                                    [room.id]: { ...customDraft, watts: e.target.value },
                                  }))
                                }
                                className="col-span-1 sm:col-span-2 lg:col-span-2 h-9 px-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-mono-num text-slate-900 dark:text-white"
                              />
                              <input
                                type="number"
                                step="0.01"
                                min="0.1"
                                max="1"
                                placeholder="PF"
                                value={customDraft.pf}
                                onChange={(e) =>
                                  setCustomDraftByRoom((prev) => ({
                                    ...prev,
                                    [room.id]: { ...customDraft, pf: e.target.value },
                                  }))
                                }
                                className="col-span-1 sm:col-span-1 lg:col-span-1 h-9 px-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-mono-num text-slate-900 dark:text-white"
                              />
                              <input
                                type="number"
                                min="1"
                                placeholder="Qty"
                                value={customDraft.qty}
                                onChange={(e) =>
                                  setCustomDraftByRoom((prev) => ({
                                    ...prev,
                                    [room.id]: { ...customDraft, qty: e.target.value },
                                  }))
                                }
                                className="col-span-1 sm:col-span-1 lg:col-span-1 h-9 px-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-mono-num text-slate-900 dark:text-white"
                              />
                              <button
                                type="button"
                                onClick={() => handleAddCustom(room)}
                                className="col-span-2 sm:col-span-2 lg:col-span-2 h-9 px-3 rounded-lg bg-[#0B1F3A] dark:bg-slate-700 text-white text-xs font-bold hover:opacity-95 cursor-pointer"
                              >
                                + Custom Load
                              </button>
                            </div>
                            {customErrByRoom[room.id] && (
                              <p className="text-[11px] font-semibold text-red-600 dark:text-red-400">
                                {customErrByRoom[room.id]}
                              </p>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
