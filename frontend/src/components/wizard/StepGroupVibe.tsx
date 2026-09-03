'use client';

import React from 'react';
import { User, Users, Heart, Users2, Sparkles, Check } from 'lucide-react';
import { GroupType, TripInterest } from '@safarai/types';

interface StepGroupVibeProps {
  groupType: GroupType;
  travelerCount: number;
  interests: TripInterest[];
  onUpdateGroupType: (type: GroupType) => void;
  onUpdateTravelerCount: (count: number) => void;
  onToggleInterest: (interest: TripInterest) => void;
}

const GROUP_OPTIONS: Array<{
  type: GroupType;
  title: string;
  desc: string;
  defaultCount: number;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    type: 'SOLO',
    title: 'Solo Explorer',
    desc: 'Freedom, reflection, spontaneous detours',
    defaultCount: 1,
    icon: User,
  },
  {
    type: 'COUPLE',
    title: 'Romantic Couple',
    desc: 'Boutique stays, scenic lookouts, sunset drives',
    defaultCount: 2,
    icon: Heart,
  },
  {
    type: 'FAMILY',
    title: 'Family with Kids',
    desc: 'Comfortable stops, clean amenities, child-safe',
    defaultCount: 4,
    icon: Users2,
  },
  {
    type: 'FRIENDS',
    title: 'Adventure Squad',
    desc: 'Action-packed trails, highway food, group memories',
    defaultCount: 4,
    icon: Users,
  },
];

const INTEREST_OPTIONS: Array<{
  key: TripInterest;
  label: string;
  icon: string;
  desc: string;
}> = [
  { key: 'HERITAGE', label: 'Heritage & Forts', icon: '🏰', desc: 'Ancient monuments & palaces' },
  { key: 'NATURE', label: 'Nature & Ghats', icon: '🌲', desc: 'Mountain passes & waterfalls' },
  { key: 'FOOD', label: 'Highway Dhabas', icon: '🍲', desc: 'Iconic street food & local thalis' },
  { key: 'BEACHES', label: 'Coastal Drives', icon: '🏖️', desc: 'Coastlines & sunset shores' },
  { key: 'ADVENTURE', label: 'High Adventure', icon: '🧗', desc: 'Trekking & outdoor exploration' },
  { key: 'SPIRITUAL', label: 'Spiritual & Serene', icon: '🕉️', desc: 'Sacred temples & quiet retreats' },
];

export const StepGroupVibe: React.FC<StepGroupVibeProps> = ({
  groupType,
  travelerCount,
  interests,
  onUpdateGroupType,
  onUpdateTravelerCount,
  onToggleInterest,
}) => {
  const handleSelectGroup = (option: (typeof GROUP_OPTIONS)[0]) => {
    onUpdateGroupType(option.type);
    if (option.type === 'SOLO') {
      onUpdateTravelerCount(1);
    } else if (travelerCount === 1) {
      onUpdateTravelerCount(option.defaultCount);
    }
  };

  return (
    <div className="w-full space-y-6">
      <div className="text-center mb-6">
        <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-violet-100 text-violet-800 text-[11px] font-black uppercase tracking-wider rounded-full border border-violet-300">
          Step 4 • Travel Party & Exploration Vibe
        </span>
        <h2 className="text-2xl sm:text-3xl font-black text-slate-900 mt-2 tracking-tight">
          Who Is Traveling & What Do You Love?
        </h2>
        <p className="text-slate-600 text-xs sm:text-sm max-w-lg mx-auto mt-1">
          Tell us about your squad dynamics and passions. SafarAI customizes recommendations for safe stops, romance, or group excitement.
        </p>
      </div>

      {/* Group Type Grid */}
      <div>
        <div className="flex items-center justify-between mb-3 px-1">
          <label className="text-xs font-black text-slate-900 uppercase tracking-wider">
            1. Select Party Dynamics
          </label>
          <span className="text-[11px] font-bold text-slate-500">
            Total Travelers: <span className="text-violet-700 font-black">{travelerCount}</span>
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {GROUP_OPTIONS.map((opt) => {
            const isSelected = groupType === opt.type;
            const Icon = opt.icon;

            return (
              <button
                key={opt.type}
                type="button"
                onClick={() => handleSelectGroup(opt)}
                className={`p-4 rounded-2xl border-2 text-left transition-all duration-200 flex flex-col justify-between min-h-[120px] ${
                  isSelected
                    ? 'bg-gradient-to-br from-violet-900 to-slate-950 text-white border-violet-950 shadow-neo ring-2 ring-violet-500/20'
                    : 'bg-white border-slate-200 text-slate-900 hover:border-slate-400 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center border ${
                      isSelected
                        ? 'bg-violet-500 text-white border-violet-400'
                        : 'bg-violet-50 text-violet-600 border-violet-200'
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  {isSelected && <Check className="w-4 h-4 text-violet-300" />}
                </div>

                <div className="mt-3">
                  <h4 className="text-sm font-black tracking-tight">{opt.title}</h4>
                  <p
                    className={`text-[11px] font-medium leading-snug line-clamp-2 mt-0.5 ${
                      isSelected ? 'text-violet-200' : 'text-slate-500'
                    }`}
                  >
                    {opt.desc}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Traveler Count Adjuster */}
      {groupType !== 'SOLO' && (
        <div className="bg-white border-2 border-slate-200 rounded-2xl p-4 flex items-center justify-between gap-4">
          <div>
            <div className="text-xs font-black text-slate-900">Exact Traveler Count</div>
            <div className="text-[11px] font-medium text-slate-500">
              For seating room, hotel rooms & restaurant reservations
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => onUpdateTravelerCount(Math.max(2, travelerCount - 1))}
              className="w-9 h-9 rounded-xl border-2 border-slate-900 bg-slate-100 hover:bg-slate-200 text-slate-900 font-black text-base flex items-center justify-center active:scale-95"
            >
              -
            </button>
            <span className="w-10 text-center font-black text-slate-900 text-base">
              {travelerCount}
            </span>
            <button
              type="button"
              onClick={() => onUpdateTravelerCount(Math.min(15, travelerCount + 1))}
              className="w-9 h-9 rounded-xl border-2 border-slate-900 bg-slate-100 hover:bg-slate-200 text-slate-900 font-black text-base flex items-center justify-center active:scale-95"
            >
              +
            </button>
          </div>
        </div>
      )}

      {/* Travel Vibe & Interests */}
      <div>
        <div className="flex items-center justify-between mb-3 px-1">
          <label className="text-xs font-black text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-violet-500" />
            2. Choose Travel Vibe & Interests (Select 1 or more)
          </label>
          <span className="text-[11px] font-bold text-slate-500">{interests.length} Selected</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {INTEREST_OPTIONS.map((item) => {
            const isSelected = interests.includes(item.key);

            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onToggleInterest(item.key)}
                className={`p-3.5 rounded-2xl border-2 text-left transition-all flex items-start justify-between ${
                  isSelected
                    ? 'bg-violet-50 border-violet-600 text-violet-950 shadow-sm'
                    : 'bg-white border-slate-200 text-slate-900 hover:border-slate-300'
                }`}
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-lg">{item.icon}</span>
                    <span className="text-xs font-black">{item.label}</span>
                  </div>
                  <p className="text-[10px] font-medium text-slate-500 mt-1 line-clamp-1">
                    {item.desc}
                  </p>
                </div>
                <div
                  className={`w-5 h-5 rounded-lg border flex items-center justify-center shrink-0 ml-1 ${
                    isSelected
                      ? 'bg-violet-600 border-violet-600 text-white'
                      : 'border-slate-300 bg-slate-50'
                  }`}
                >
                  {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
