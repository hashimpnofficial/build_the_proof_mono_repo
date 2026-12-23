"use client";
import { useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { Button } from "@astryxdesign/core/Button";
import { Drawer } from "@astryxdesign/core/Drawer";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { MultiSelector } from "@astryxdesign/core/MultiSelector";
import { TextInput } from "@astryxdesign/core/TextInput";
import { VStack } from "@astryxdesign/core/VStack";
import type { AppData } from "@/lib/data";
import { AVAILABILITY_LABEL, filterCount, NO_FILTERS, proofFilterParams, type ProofFilters } from "@/lib/proof-filters";
import { useDebounced } from "../collections";
import { Pick } from "./controls";

/** The chosen filters, and the request they make. Typed ones wait for a pause, so the list is not asked for on every letter. */
export function useProofFilters(initial: ProofFilters = NO_FILTERS) {
  const [filters, setFilters] = useState(initial), role = useDebounced(filters.role), location = useDebounced(filters.location);
  const query = proofFilterParams({ ...filters, role: filters.role && role, location: filters.location && location }).toString();
  return { filters, setFilters, query, clear: () => setFilters(NO_FILTERS) };
}

/** The Filters button on Home and Explore, and the panel it opens. The list behind it updates as filters change. */
export function ProofFiltersButton({ data, filters, onChange }: { data: AppData; filters: ProofFilters; onChange: (filters: ProofFilters) => void }) {
  const [isOpen, setOpen] = useState(false);
  const count = filterCount(filters), set = (patch: Partial<ProofFilters>) => onChange({ ...filters, ...patch });
  return (
    <>
      <Button size="lg" label={count ? `Filters, ${count} in use` : "Filters"} icon={<SlidersHorizontal size={16} />} aria-haspopup="dialog" onClick={() => setOpen(true)}>{count ? `Filters (${count})` : "Filters"}</Button>
      <Drawer isOpen={isOpen} onOpenChange={setOpen} label="Filter proofs" width={400} padding={0} experimental={{ isFullWidthOnMobile: true }}>
        <VStack className="min-h-full">
          <VStack gap={5} padding={6} className="flex-1">
            <HStack justify="between" align="center" gap={3}>
              <Heading level={2} weight="semibold">Filters</Heading>
              <Button size="lg" variant="ghost" label="Close" onClick={() => setOpen(false)} />
            </HStack>
            <Pick label="Category" isLabelHidden={false} width="100%" value={filters.category} onChange={category => set({ category })} options={[{ value: "", label: "All categories" }, ...data.skillCategories.map(c => ({ value: c.slug, label: c.name }))]} />
            <MultiSelector label="Skills" size="lg" width="100%" placeholder="All skills" hasSearch hasClear searchPlaceholder="Search skills" triggerDisplay="labels" value={filters.skills} onChange={skills => set({ skills })} options={data.skills.map(s => ({ value: s.slug, label: s.name }))} />
            <TextInput label="Role" size="lg" width="100%" placeholder="e.g. Product designer" value={filters.role} onChange={role => set({ role: role.slice(0, 100) })} hasClear />
            <TextInput label="Location" size="lg" width="100%" placeholder="City or country" value={filters.location} onChange={location => set({ location: location.slice(0, 100) })} hasClear />
            <Pick label="Availability" isLabelHidden={false} width="100%" value={filters.availability} onChange={availability => set({ availability })} options={[{ value: "", label: "Any availability" }, ...Object.entries(AVAILABILITY_LABEL).map(([value, label]) => ({ value, label }))]} />
          </VStack>
          <HStack gap={3} justify="between" className="sticky bottom-0 border-t border-border bg-surface px-6 py-4">
            <Button size="lg" label="Clear all" isDisabled={!count} onClick={() => onChange(NO_FILTERS)} />
            <Button size="lg" variant="primary" label="Show proofs" onClick={() => setOpen(false)} />
          </HStack>
        </VStack>
      </Drawer>
    </>
  );
}
