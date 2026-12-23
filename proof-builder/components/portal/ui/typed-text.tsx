import { Check } from "lucide-react";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import { listItems } from "@/lib/role-detail";

/** Text the company typed. Several lines read as a list; one paragraph stays a paragraph. */
export function TypedText({ title, text }: { title: string; text: string | null | undefined }) {
  const items = listItems(text);
  if (!items.length) return null;
  return (
    <VStack as="section" gap={2} className="min-w-0 flex-[1_1_300px]">
      <Heading level={2} weight="semibold">{title}</Heading>
      {items.length === 1 ? <Text as="p" className="[overflow-wrap:anywhere]">{items[0]}</Text>
        : <ul className="grid list-none gap-2 p-0">{items.map((item, i) => <li key={i} className="flex gap-2.5"><Check size={17} aria-hidden="true" className="mt-0.5 shrink-0 text-accent-bg" /><Text className="min-w-0 [overflow-wrap:anywhere]">{item}</Text></li>)}</ul>}
    </VStack>
  );
}
