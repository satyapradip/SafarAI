'use client';

import React from 'react';
import { IndianRupee, UtensilsCrossed, Check } from 'lucide-react';
import { BudgetTier, DietaryPreference } from '@safarai/types';

interface StepBudgetFoodProps {
  budgetTier: BudgetTier;
  dietaryPreferences: DietaryPreference[];
  onUpdateBudgetTier: (tier: BudgetTier) => void;
  onToggleDietary: (diet: DietaryPreference) => void;
}

const BUDGET_TIERS: Array<{
  tier: BudgetTier;
  title: string;
  range: string;
  desc: string;
  badge: string;
}> = [
  {
    tier: 'BUDGET',
    title: 'Backpacker / Budget',
    range: '₹1,500 – ₹3,000 / day',
    desc: 'Clean rustic dhabas, budget roadhouses, economical driving pace',
    badge: '₹ Economical',
  },
  {
    tier: 'BALANCED',
    title: 'Comfort / Balanced',
    range: '₹3,000 – ₹7,000 / day',
    desc: '3-4★ boutique stays, top-rated highway eateries, fast charging lounges',
    badge: '₹₹ Recommended',
  },
  {
    tier: 'LUXURY',
    title: 'Luxury / Boutique',
    range: '₹7,000+ / day',
    desc: '5★ heritage palaces, gourmet fine-dining stops, premier amenities',
    badge: '₹₹₹ Premium',
  },
];

const DIETARY_OPTIONS: Array<{
  key: DietaryPreference;
  label: string;
  icon: string;
  desc: string;
}> = [
  { key: 'PURE_VEG', label: '100% Pure Veg', icon: '🥗', desc: 'Strict vegetarian eateries only' },
  { key: 'LOCAL_FLAVORS', label: 'Local Regional Specialties', icon: '🍲', desc: 'Authentic local highway food' },
  { key: 'JAIN', label: 'Jain Friendly', icon: '🥕', desc: 'No onion, garlic or root crops' },
  { key: 'HALAL', label: 'Halal Friendly', icon: '🥩', desc: 'Prefer halal meal options' },
  { key: 'VEGAN', label: 'Plant-Based Vegan', icon: '🥑', desc: 'Zero dairy or animal products' },
];

export const StepBudgetFood: React.FC<StepBudgetFoodProps> = ({
  budgetTier,
  dietaryPreferences,
  onUpdateBudgetTier,
  onToggleDietary,
}) => {
  return (
    <div className="w-full space-y-6">
      <div className="text-center mb-6">
        <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-amber-100 text-amber-800 text-[11px] font-black uppercase tracking-wider rounded-full border border-amber-300">
          Step 5 • Budget & Highway Food Tastes
        </span>
        <h2 className="text-2xl sm:text-3xl font-black text-slate-900 mt-2 tracking-tight">
          How Do You Like to Dine & Spend?
        </h2>
        <p className="text-slate-600 text-xs sm:text-sm max-w-lg mx-auto mt-1">
          Select your spending comfort level and dietary needs. Your preferences guide the suggestions; check each place yourself before you stop.
        </p>
      </div>

      {/* Budget Tiers */}
      <div>
        <div className="flex items-center justify-between mb-3 px-1">
          <label className="text-xs font-black text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
            <IndianRupee className="w-4 h-4 text-amber-500" />
            1. Trip Budget Bracket
          </label>
          <span className="text-[11px] font-bold text-slate-500">Per Traveler / Day</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {BUDGET_TIERS.map((item) => {
            const isSelected = budgetTier === item.tier;

            return (
              <button
                key={item.tier}
                type="button"
                onClick={() => onUpdateBudgetTier(item.tier)}
                className={`p-5 rounded-2xl border-2 text-left transition-all duration-200 flex flex-col justify-between min-h-[140px] ${
                  isSelected
                    ? 'bg-gradient-to-br from-amber-500 to-amber-600 text-slate-950 border-amber-600 shadow-neo ring-2 ring-amber-500/30'
                    : 'bg-white border-slate-200 text-slate-900 hover:border-slate-400 hover:bg-slate-50'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span
                      className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full ${
                        isSelected ? 'bg-slate-950 text-amber-300' : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {item.badge}
                    </span>
                    {isSelected && <Check className="w-4 h-4 text-slate-950" />}
                  </div>
                  <h4 className="text-sm sm:text-base font-black tracking-tight">{item.title}</h4>
                  <div
                    className={`text-xs font-bold mt-0.5 ${
                      isSelected ? 'text-slate-900' : 'text-emerald-700'
                    }`}
                  >
                    {item.range}
                  </div>
                </div>

                <p
                  className={`text-[11px] font-medium mt-3 leading-snug ${
                    isSelected ? 'text-slate-900' : 'text-slate-500'
                  }`}
                >
                  {item.desc}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Dietary Preferences */}
      <div>
        <div className="flex items-center justify-between mb-3 px-1">
          <label className="text-xs font-black text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
            <UtensilsCrossed className="w-4 h-4 text-amber-500" />
            2. Dietary Choices & Highway Food Filters
          </label>
          <span className="text-[11px] font-bold text-slate-500">
            {dietaryPreferences.length} Active Filters
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {DIETARY_OPTIONS.map((diet) => {
            const isSelected = dietaryPreferences.includes(diet.key);

            return (
              <button
                key={diet.key}
                type="button"
                onClick={() => onToggleDietary(diet.key)}
                className={`p-3.5 rounded-2xl border-2 text-left transition-all flex items-start justify-between ${
                  isSelected
                    ? 'bg-amber-50 border-amber-500 text-amber-950 shadow-sm'
                    : 'bg-white border-slate-200 text-slate-900 hover:border-slate-300'
                }`}
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-lg">{diet.icon}</span>
                    <span className="text-xs font-black">{diet.label}</span>
                  </div>
                  <p className="text-[10px] font-medium text-slate-500 mt-1 line-clamp-1">
                    {diet.desc}
                  </p>
                </div>
                <div
                  className={`w-5 h-5 rounded-lg border flex items-center justify-center shrink-0 ml-1 ${
                    isSelected
                      ? 'bg-amber-600 border-amber-600 text-white'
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
