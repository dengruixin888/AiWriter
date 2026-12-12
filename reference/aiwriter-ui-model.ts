/** Independent TypeScript model derived from observed AiWriter state and actions. */
export type UsageMode = "primary" | "support" | "standalone";
export type SkillOrigin = "official" | "user" | "imported" | "decompose";
export type SaveState = "idle" | "saving" | "saved" | "error";

export interface Book {
  id: string;
  title: string;
  genre?: string;
  pov?: string;
  status?: string;
  coverImage?: string;
  wordCount: number;
  chapterCount: number;
  primarySkillId?: string;
  supportSkillIds: string[];
}

export interface WritingFile {
  id: string;
  bookId: string;
  name: string;
  path: string;
  kind: "folder" | "document" | "asset";
  aiEnabled: boolean;
  wordCount: number;
  revision: number;
}

export interface Skill {
  id: string;
  name: string;
  description: string;
  promptTemplate: string;
  kind: "craft" | "style" | "workflow";
  usageMode: UsageMode;
  origin: SkillOrigin;
  enabled: boolean;
}

export interface WorkspaceLayout {
  leftCollapsed: boolean;
  rightCollapsed: boolean;
  leftWidth: number;
  rightWidth: number;
  centerView: "chat" | "editor" | "reader";
  focusMode: boolean;
  chatWidth: number;
  treeOpen: boolean;
}

export interface EditorState {
  fileId?: string;
  content: string;
  snapshot: string;
  saveState: SaveState;
  wordCount: number;
  dirty: boolean;
}

export interface TaskProgress {
  taskId: string;
  phase: string;
  completed: number;
  total?: number;
  streaming: boolean;
  reasoning: boolean;
  stoppable: boolean;
  recoverable: boolean;
}

export interface WriterWorkspaceState {
  book?: Book;
  files: WritingFile[];
  skills: Skill[];
  layout: WorkspaceLayout;
  editor: EditorState;
  task?: TaskProgress;
  webSearchEnabled: boolean;
  activeModelId?: string;
  activeSessionId?: string;
  settingsOpen: boolean;
}

export type WriterAction =
  | { type: "book.select"; bookId: string }
  | { type: "book.create"; title: string; genre?: string }
  | { type: "outline.generate"; volume?: number }
  | { type: "file.open"; fileId: string }
  | { type: "file.save"; fileId: string; content: string }
  | { type: "file.revise"; fileId: string; instruction: string }
  | { type: "chapter.continue"; fileId: string; length?: "short" | "medium" | "long" }
  | { type: "chapter.audit"; fileId: string; dimensions: string[] }
  | { type: "task.stop"; taskId: string }
  | { type: "task.recover"; taskId: string }
  | { type: "layout.patch"; patch: Partial<WorkspaceLayout> }
  | { type: "model.select"; modelId: string };
