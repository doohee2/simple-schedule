"use client";

import {
  ALL_CATEGORY_ID,
  CustomCategory,
  getCategoryColorStyle,
} from "@/types/category";

interface FilterCategoriesProps {
  selected: string;
  onSelect: (categoryId: string) => void;
  onRefetch?: () => void;
  categories: CustomCategory[];
}

const ALL_SELECTED_CLASS =
  "bg-pastel-all text-pastel-all-on border border-transparent shadow-[0_4px_20px_rgba(0,0,0,0.04)]";
const UNSELECTED_CLASS =
  "bg-transparent text-on-surface border border-outline-variant hover:bg-surface-variant";

export default function FilterCategories({
  selected,
  onSelect,
  onRefetch,
  categories,
}: FilterCategoriesProps) {
  const isAllSelected = selected === ALL_CATEGORY_ID;

  return (
    <section className="overflow-x-auto hide-scrollbar flex-shrink-0">
      <div className="flex items-center">
        {/* 전체 조회 버튼 - 고정 시스템 필터 */}
        <button
          key={ALL_CATEGORY_ID}
          title="전체"
          onClick={() => {
            if (isAllSelected && onRefetch) {
              onRefetch();
            } else {
              onSelect(ALL_CATEGORY_ID);
            }
          }}
          className={`h-[42px] shrink-0 font-label-caps text-label-caps whitespace-nowrap transition-all active:scale-95 mr-1.5 rounded-md flex items-center justify-center ${
            isAllSelected
              ? `px-4 ${ALL_SELECTED_CLASS} font-bold gap-2`
              : `w-[48px] ${UNSELECTED_CLASS}`
          }`}
        >
          <span className="material-symbols-outlined text-[20px]">search</span>
          {isAllSelected && <span>전체</span>}
        </button>

        {/* 동적 커스텀 카테고리 버튼들 */}
        <div className="flex space-x-1">
          {categories.map((category) => {
            const isSelected = selected === category.id;
            const style = getCategoryColorStyle(category.color);
            return (
              <button
                key={category.id}
                onClick={() => onSelect(category.id)}
                className={`h-[42px] shrink-0 font-label-caps text-label-caps whitespace-nowrap transition-all active:scale-95 rounded-md flex items-center justify-center ${
                  isSelected
                    ? `px-4 ${style.chipSelected} font-bold gap-2`
                    : `w-[48px] ${UNSELECTED_CLASS}`
                }`}
                title={category.label}
              >
                <span className="material-symbols-outlined text-[20px]">
                  {category.icon}
                </span>
                {isSelected && <span>{category.label}</span>}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
