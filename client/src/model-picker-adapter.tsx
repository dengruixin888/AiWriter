import {
  ModelPicker,
  type ModelCapability,
  type ModelPickerProvider,
  type ThinkingEffort,
} from "./model-picker";
import type { ReactNode } from "react";
import { displayModelName, resolveProviderIconKey } from "./provider-icons";

export type AiWriterModelChannel = {
  id: string;
  providerId?: string;
  baseUrl?: string;
  modelsUrl?: string;
  iconKey?: string;
  iconUrl?: string;
  label: string;
  model?: string;
  models?: string[];
  modelLabels?: Record<string, string>;
  modelCatalog?: Record<string, AiWriterCatalogModel>;
  categoryKey?: string;
  categoryName?: string;
  categoryIconKey?: string;
  categoryIconUrl?: string;
  builtin?: boolean;
  available?: boolean;
  icon?: ReactNode;
};

export type AiWriterCatalogModel = {
  id?: string;
  modelKey?: string;
  name?: string;
  displayName?: string;
  description?: string;
  categoryKey?: string;
  categoryName?: string;
  iconKey?: string;
  iconUrl?: string;
  enabled?: boolean;
  [key: string]: unknown;
};

export type AiWriterModelCatalog = {
  models?: readonly AiWriterCatalogModel[];
  premium?: readonly AiWriterCatalogModel[];
  categories?: readonly {
    key?: string;
    categoryKey?: string;
    name?: string;
    displayName?: string;
    iconKey?: string;
    iconUrl?: string;
    sortOrder?: number;
  }[];
};

export type AiWriterModelPickerProps = {
  channels: readonly AiWriterModelChannel[];
  catalog?: AiWriterModelCatalog;
  activeChannelId?: string;
  thinking?: ThinkingEffort;
  defaultThinking?: ThinkingEffort;
  onChange: (modelId: string, channelId: string, thinking?: ThinkingEffort) => void;
};

// Every configured model gets the same user-facing effort scale. Providers may
// interpret the values differently, but the selected value is always retained
// and forwarded through the request adapter.
const UNIVERSAL_THINKING: readonly ThinkingEffort[] = ["low", "medium", "high", "max"];

function capabilitiesFor(channel: AiWriterModelChannel): readonly ModelCapability[] {
  return ["reasoning", ...(channel.builtin ? ["image" as const] : [])];
}

/** Converts the local channel contract into the provider/model contract used by the supplied picker. */
export function toModelPickerProviders(
  channels: readonly AiWriterModelChannel[],
  catalog?: AiWriterModelCatalog,
): readonly ModelPickerProvider[] {
  const catalogById = new Map<string, AiWriterCatalogModel>();
  for (const item of [...(catalog?.models ?? []), ...(catalog?.premium ?? [])]) {
    const id = String(item.id ?? item.modelKey ?? "").trim();
    if (id && !catalogById.has(id)) catalogById.set(id, item);
  }
  const categories = new Map<string, ModelPickerProvider>();
  const providers: ModelPickerProvider[] = [];
  const categoryInfo = new Map(
    (catalog?.categories ?? []).map((category) => {
      const key = String(category.categoryKey ?? category.key ?? "").trim().toLowerCase();
      return [key, category] as const;
    }),
  );
  for (const channel of channels.filter((item) => item.available !== false)) {
      const models = channel.models?.length
        ? channel.models
        : channel.model
          ? [channel.model]
          : [];
      for (const id of models) {
        const metadata = channel.modelCatalog?.[id] ?? catalogById.get(id);
        if (metadata?.enabled === false) continue;
        const categoryKey = channel.builtin
          ? String(metadata?.categoryKey ?? channel.categoryKey ?? "other").trim().toLowerCase()
          : `channel:${channel.id}`;
        const configuredCategory = categoryInfo.get(categoryKey);
        const provider = categories.get(categoryKey) ?? {
          id: categoryKey,
          categoryKey,
          name: String(
            metadata?.categoryName ??
              configuredCategory?.displayName ??
              configuredCategory?.name ??
              channel.categoryName ??
              (channel.builtin ? categoryKey : channel.label),
          ),
          icon: channel.icon,
          iconKey: resolveProviderIconKey({ ...channel, categoryIconKey: metadata?.iconKey ?? configuredCategory?.iconKey ?? channel.categoryIconKey }),
          iconUrl: metadata?.iconUrl ?? configuredCategory?.iconUrl ?? channel.categoryIconUrl ?? channel.iconUrl,
          sortOrder: configuredCategory?.sortOrder ?? 0,
          models: [],
        } satisfies ModelPickerProvider;
        provider.models.push({
          id,
          channelId: channel.id,
          categoryKey,
          categoryName: provider.name,
          categoryIconKey: provider.iconKey,
          categoryIconUrl: provider.iconUrl,
          name: String(metadata?.displayName ?? metadata?.name ?? channel.modelLabels?.[id] ?? displayModelName(id)),
          description: String(metadata?.description ?? (channel.builtin ? "AiWriter 内置模型" : "OpenAI 兼容渠道")),
          capabilities: capabilitiesFor(channel),
          thinking: UNIVERSAL_THINKING,
          defaultThinking: "medium",
          available: true,
        });
        categories.set(categoryKey, provider);
      }
      if (!channel.builtin && models.length === 0) {
        providers.push({
          id: channel.id,
          name: channel.label,
          icon: channel.icon,
          models: [],
        });
      }
  }
  providers.push(...categories.values());
  return providers
    .filter((provider) => provider.models.length > 0)
    .sort((left, right) => (left.sortOrder ?? 0) - (right.sortOrder ?? 0));
}

export function AiWriterModelPicker({
  channels,
  catalog,
  activeChannelId,
  thinking,
  defaultThinking,
  onChange,
}: AiWriterModelPickerProps) {
  const providers = toModelPickerProviders(channels, catalog);
  const activeChannel = channels.find((channel) => channel.id === activeChannelId);
  const value = activeChannel?.model;

  return (
    <ModelPicker
      providers={providers}
      value={value}
      thinking={thinking}
      defaultThinking={defaultThinking}
      onValueChange={onChange}
    />
  );
}
