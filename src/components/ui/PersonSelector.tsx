'use client';

import React, { useState, useEffect } from 'react';
import { Plus, X, UserPlus, Check } from 'lucide-react';
import { Person, PersonRole } from '@/types';
import { PERSON_ROLE_LABELS, getPersonAllNames } from '@/lib/people-utils';

interface PersonSelectorProps {
  people: Person[];
  personId?: string;
  personName: string;
  label: string;
  required?: boolean;
  placeholder?: string;
  defaultRole?: PersonRole;
  onChange: (selection: { personId?: string; name: string; person?: Person }) => void;
  onAddPerson?: (data: Omit<Person, 'id' | 'createdAt'>) => Person;
}

export const PersonSelector: React.FC<PersonSelectorProps> = ({
  people,
  personId,
  personName,
  label,
  required = false,
  placeholder = 'Name',
  defaultRole = 'other',
  onChange,
  onAddPerson,
}) => {
  const [showQuickCreate, setShowQuickCreate] = useState(false);
  const [manualMode, setManualMode] = useState(false);
  const [newName, setNewName] = useState('');
  const [newRole, setNewRole] = useState<PersonRole>(defaultRole);
  const [newPhone, setNewPhone] = useState('');

  const sortedPeople = [...people].sort((a, b) => a.name.localeCompare(b.name));

  // Detect if current value matches a saved person (by id or any name/alias)
  const matchedPerson =
    (personId ? people.find((p) => p.id === personId) : undefined) ||
    (personName.trim()
      ? people.find((p) =>
          getPersonAllNames(p).some(
            (n) => n.toLowerCase() === personName.trim().toLowerCase()
          )
        )
      : undefined);

  useEffect(() => {
    if (matchedPerson) {
      setManualMode(false);
    } else if (personName.trim()) {
      setManualMode(true);
    } else {
      setManualMode(false);
    }
  }, [matchedPerson?.id, personName]);

  const selectValue = matchedPerson ? matchedPerson.id : manualMode ? '__custom__' : '';

  const handleSelectChange = (val: string) => {
    if (val === '__custom__') {
      setManualMode(true);
      onChange({ personId: undefined, name: matchedPerson ? '' : personName });
      return;
    }
    if (!val) {
      setManualMode(false);
      onChange({ personId: undefined, name: '' });
      return;
    }
    const chosen = people.find((p) => p.id === val);
    if (chosen) {
      setManualMode(false);
      onChange({ personId: chosen.id, name: chosen.name, person: chosen });
    }
  };

  const handleQuickCreate = () => {
    if (!newName.trim() || !onAddPerson) return;
    const created = onAddPerson({
      name: newName.trim(),
      role: newRole,
      phone: newPhone.trim() || undefined,
    });
    setManualMode(false);
    setShowQuickCreate(false);
    setNewName('');
    setNewPhone('');
    onChange({ personId: created.id, name: created.name, person: created });
  };

  const handleSaveManualToPeople = () => {
    if (!personName.trim() || !onAddPerson) return;
    const created = onAddPerson({
      name: personName.trim(),
      role: defaultRole,
    });
    setManualMode(false);
    onChange({ personId: created.id, name: created.name, person: created });
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <label className="block text-[11px] font-medium text-zinc-400">{label}</label>
        {onAddPerson && (
          <button
            type="button"
            onClick={() => {
              setNewRole(defaultRole);
              setShowQuickCreate((prev) => !prev);
            }}
            className="text-[11px] font-semibold text-sky-400 hover:text-sky-300 flex items-center gap-1 transition-colors cursor-pointer"
          >
            {showQuickCreate ? (
              <>
                <X className="w-3 h-3" />
                <span>Cancel</span>
              </>
            ) : (
              <>
                <Plus className="w-3 h-3 stroke-[2.5]" />
                <span>New Person</span>
              </>
            )}
          </button>
        )}
      </div>

      {showQuickCreate ? (
        <div className="bg-[#12141a] p-2.5 rounded-none border border-sky-700 space-y-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="text"
              autoFocus
              placeholder="Person name"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleQuickCreate();
                } else if (e.key === 'Escape') {
                  setShowQuickCreate(false);
                }
              }}
              className="bg-[#171922] text-white text-xs px-2.5 py-2 rounded-none border border-[#2c303d] focus:outline-none focus:border-[#52596e]"
            />
            <select
              value={newRole}
              onChange={(e) => setNewRole(e.target.value as PersonRole)}
              className="bg-[#171922] text-white text-xs px-2.5 py-2 rounded-none border border-[#2c303d] focus:outline-none focus:border-[#52596e]"
            >
              {Object.entries(PERSON_ROLE_LABELS).map(([k, lbl]) => (
                <option key={k} value={k}>
                  {lbl}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              placeholder="Phone / WhatsApp (Optional)"
              value={newPhone}
              onChange={(e) => setNewPhone(e.target.value)}
              className="flex-1 bg-[#171922] text-white text-xs px-2.5 py-1.5 rounded-none border border-[#2c303d] focus:outline-none focus:border-[#52596e]"
            />
            <button
              type="button"
              onClick={handleQuickCreate}
              disabled={!newName.trim()}
              className="px-3 py-1.5 rounded-none text-xs font-semibold text-zinc-950 bg-white hover:bg-zinc-100 disabled:opacity-40 transition-colors shrink-0 flex items-center gap-1 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Save</span>
            </button>
          </div>
        </div>
      ) : (
        <>
          <select
            value={selectValue}
            onChange={(e) => handleSelectChange(e.target.value)}
            required={required && !manualMode}
            className="w-full bg-[#171922] text-white text-xs px-3 py-2.5 rounded-none border border-[#2c303d] focus:outline-none focus:border-[#52596e] cursor-pointer"
          >
            <option value="">
              {required ? '-- Select person --' : '-- None (Optional) --'}
            </option>
            {sortedPeople.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
                {p.role ? ` (${PERSON_ROLE_LABELS[p.role] || p.role})` : ''}
              </option>
            ))}
            <option value="__custom__">+ Type custom name...</option>
          </select>

          {manualMode && (
            <div className="flex items-center gap-2">
              <input
                type="text"
                placeholder={placeholder}
                value={personName}
                onChange={(e) => onChange({ personId: undefined, name: e.target.value })}
                required={required}
                className="flex-1 bg-[#171922] text-white text-xs px-3 py-2 rounded-none border border-[#2c303d] focus:outline-none focus:border-[#52596e]"
              />
              {onAddPerson && personName.trim() && (
                <button
                  type="button"
                  onClick={handleSaveManualToPeople}
                  title="Save to People list"
                  className="px-2.5 py-2 rounded-none text-[11px] font-medium bg-[#181b23] hover:bg-[#20242f] text-sky-400 border border-[#2c303d] flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Save</span>
                </button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};
