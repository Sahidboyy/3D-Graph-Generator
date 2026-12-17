import React, { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  FilePlus2,
  GripVertical,
  Pencil,
  Pin,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  buildProjectThumbnailSvgDataUrl,
  formatDurationCompact,
  formatRelativeEdited,
  getOrderedFilteredProjects,
  getProjectDurationSeconds,
  type StudioProject,
} from '../utils/projects';

interface ProjectsSidebarProps {
  projects: StudioProject[];
  activeProjectId: string;
  isCollapsed: boolean;
  isMobileOpen: boolean;
  onToggleCollapse: () => void;
  onCloseMobile: () => void;
  onSelectProject: (id: string) => void;
  onCreateBlank: () => void;
  onDuplicateProject: (id: string) => void;
  onRenameProject: (id: string, name: string) => void;
  onTogglePin: (id: string) => void;
  onRequestDelete: (project: StudioProject) => void;
  onReorderProjects: (fromId: string, toId: string) => void;
}

export const ProjectsSidebar: React.FC<ProjectsSidebarProps> = ({
  projects,
  activeProjectId,
  isCollapsed,
  isMobileOpen,
  onToggleCollapse,
  onCloseMobile,
  onSelectProject,
  onCreateBlank,
  onDuplicateProject,
  onRenameProject,
  onTogglePin,
  onRequestDelete,
  onReorderProjects,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [isNewMenuOpen, setIsNewMenuOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingDraft, setEditingDraft] = useState('');
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  const visibleProjects = useMemo(
    () => getOrderedFilteredProjects(projects, searchQuery),
    [projects, searchQuery]
  );

  const startRename = (proj: StudioProject) => {
    setEditingId(proj.id);
    setEditingDraft(proj.name);
  };

  const commitRename = () => {
    if (editingId && editingDraft.trim()) {
      onRenameProject(editingId, editingDraft.trim());
    }
    setEditingId(null);
    setEditingDraft('');
  };

  const sidebarBody = (
    <div className="flex flex-col h-full min-h-0 bg-[#121215]">
      {/* Header */}
      <div className="px-3 py-2.5 border-b border-zinc-800 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
            Projects
          </span>
          <span className="text-[11px] font-medium text-zinc-500 tabular-nums">
            {projects.length}
          </span>
        </div>

        <div className="flex items-center gap-1 relative">
          <button
            type="button"
            onClick={() => setIsNewMenuOpen((o) => !o)}
            aria-expanded={isNewMenuOpen}
            aria-haspopup="menu"
            title="Create new project"
            className="bg-[#18181c] hover:bg-zinc-800 border border-zinc-800 text-zinc-200 px-2 py-1 rounded-lg text-xs font-medium flex items-center gap-1 transition-colors"
          >
            <Plus className="w-3.5 h-3.5 text-[#dc2626]" />
            <span>New</span>
          </button>

          {isNewMenuOpen && (
            <div
              role="menu"
              className="absolute right-0 top-full mt-1 w-44 bg-[#18181c] border border-zinc-700 rounded-lg p-1 z-30 flex flex-col gap-0.5"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setIsNewMenuOpen(false);
                  onCreateBlank();
                }}
                className="w-full text-left px-2.5 py-2 rounded-lg text-xs text-zinc-200 hover:bg-zinc-800 flex items-center gap-2 transition-colors"
              >
                <FilePlus2 className="w-3.5 h-3.5 text-zinc-400" />
                <span>Blank Project</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setIsNewMenuOpen(false);
                  onDuplicateProject(activeProjectId);
                }}
                className="w-full text-left px-2.5 py-2 rounded-lg text-xs text-zinc-200 hover:bg-zinc-800 flex items-center gap-2 transition-colors"
              >
                <Copy className="w-3.5 h-3.5 text-zinc-400" />
                <span>Duplicate Current</span>
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Collapse projects sidebar"
            title="Collapse projects sidebar"
            className="hidden lg:flex p-1.5 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close projects drawer"
            className="lg:hidden p-1.5 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Search */}
      <div className="p-2.5 border-b border-zinc-800 shrink-0">
        <div className="relative flex items-center">
          <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 pointer-events-none" />
          <input
            type="text"
            aria-label="Search projects"
            placeholder="Search projects..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-[#09090b] border border-zinc-800 rounded-lg pl-8 pr-7 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-zinc-600"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear project search"
              className="absolute right-2 text-zinc-500 hover:text-zinc-200"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Project List */}
      <div className="flex-1 min-h-0 overflow-y-auto p-2 flex flex-col gap-2">
        {visibleProjects.length === 0 ? (
          <div className="border border-dashed border-zinc-800 rounded-lg p-4 text-center flex flex-col items-center gap-2 mt-2">
            <span className="text-xs text-zinc-400">No projects match "{searchQuery}"</span>
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="px-2.5 py-1 rounded-lg bg-[#18181c] hover:bg-zinc-800 border border-zinc-800 text-xs text-zinc-200"
            >
              Clear search
            </button>
          </div>
        ) : (
          visibleProjects.map((proj) => {
            const isActive = proj.id === activeProjectId;
            const isEditing = editingId === proj.id;
            const isDropTarget = dragOverId === proj.id && draggingId !== proj.id;
            const thumbUrl = buildProjectThumbnailSvgDataUrl(proj);
            const durationSec = getProjectDurationSeconds(proj);

            return (
              <div
                key={proj.id}
                data-testid={`project-card-${proj.id}`}
                draggable={!isEditing && !searchQuery}
                onDragStart={(e) => {
                  setDraggingId(proj.id);
                  e.dataTransfer.effectAllowed = 'move';
                  e.dataTransfer.setData('text/plain', proj.id);
                }}
                onDragOver={(e) => {
                  if (!draggingId || draggingId === proj.id) return;
                  e.preventDefault();
                  setDragOverId(proj.id);
                }}
                onDragLeave={() => {
                  if (dragOverId === proj.id) setDragOverId(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const sourceId = draggingId || e.dataTransfer.getData('text/plain');
                  if (sourceId && sourceId !== proj.id) {
                    onReorderProjects(sourceId, proj.id);
                  }
                  setDraggingId(null);
                  setDragOverId(null);
                }}
                onDragEnd={() => {
                  setDraggingId(null);
                  setDragOverId(null);
                }}
                className={`group rounded-lg border p-2 flex flex-col gap-2 transition-colors ${
                  isDropTarget
                    ? 'border-zinc-400 bg-[#18181c]'
                    : isActive
                      ? 'border-[#dc2626] bg-[#18181c]'
                      : 'border-zinc-800 bg-[#09090b] hover:border-zinc-700 hover:bg-[#18181c]'
                }`}
              >
                <div className="flex items-start gap-2 min-w-0">
                  <span
                    className={`mt-1 text-zinc-600 shrink-0 ${
                      searchQuery ? 'opacity-30' : 'cursor-grab active:cursor-grabbing group-hover:text-zinc-400'
                    }`}
                    title={searchQuery ? 'Clear search to reorder' : 'Drag to reorder'}
                  >
                    <GripVertical className="w-3.5 h-3.5" />
                  </span>

                  <button
                    type="button"
                    onClick={() => {
                      onSelectProject(proj.id);
                      onCloseMobile();
                    }}
                    className="flex items-start gap-2.5 flex-1 min-w-0 text-left focus:outline-none"
                  >
                    <img
                      src={thumbUrl}
                      alt={`${proj.name} preview`}
                      className="w-16 h-9 rounded border border-zinc-800 object-cover shrink-0 bg-zinc-950"
                    />
                    <div className="flex-1 min-w-0">
                      {isEditing ? (
                        <input
                          autoFocus
                          aria-label="Edit project name"
                          value={editingDraft}
                          onChange={(e) => setEditingDraft(e.target.value)}
                          onClick={(e) => e.stopPropagation()}
                          onBlur={commitRename}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              commitRename();
                            } else if (e.key === 'Escape') {
                              e.preventDefault();
                              setEditingId(null);
                            }
                          }}
                          className="w-full bg-[#09090b] border border-zinc-600 rounded px-1.5 py-0.5 text-xs font-semibold text-white focus:outline-none focus:border-[#dc2626]"
                        />
                      ) : (
                        <div className="text-xs font-semibold text-zinc-100 truncate">
                          {proj.name}
                        </div>
                      )}
                      <div className="text-[11px] text-zinc-400 mt-0.5 tabular-nums truncate">
                        {proj.config.items.length} pillars · {formatDurationCompact(durationSec)}
                      </div>
                      <div className="text-[11px] text-zinc-500 mt-0.5 truncate">
                        Edited {formatRelativeEdited(proj.lastEditedAt)}
                      </div>
                    </div>
                  </button>
                </div>

                {/* Actions row */}
                <div className="flex items-center justify-between pt-1.5 border-t border-zinc-800/80">
                  <button
                    type="button"
                    onClick={() => onTogglePin(proj.id)}
                    aria-label={proj.pinned ? `Unpin ${proj.name}` : `Pin ${proj.name}`}
                    aria-pressed={proj.pinned}
                    title={proj.pinned ? 'Unpin project' : 'Pin project'}
                    className={`p-1 rounded transition-colors ${
                      proj.pinned
                        ? 'text-[#dc2626] bg-red-950/30'
                        : 'text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800'
                    }`}
                  >
                    <Pin className="w-3 h-3" />
                  </button>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => startRename(proj)}
                      aria-label={`Rename ${proj.name}`}
                      title="Rename project"
                      className="p-1 rounded text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800 transition-colors"
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDuplicateProject(proj.id)}
                      aria-label={`Duplicate ${proj.name}`}
                      title="Duplicate project"
                      className="p-1 rounded text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800 transition-colors"
                    >
                      <Copy className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRequestDelete(proj)}
                      disabled={projects.length <= 1}
                      aria-label={`Delete ${proj.name}`}
                      title={
                        projects.length <= 1
                          ? 'At least one project is required'
                          : 'Delete project'
                      }
                      className="p-1 rounded text-zinc-500 hover:text-red-400 hover:bg-zinc-800 disabled:opacity-30 disabled:pointer-events-none transition-colors"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Collapsible Rail */}
      {isCollapsed ? (
        <aside className="hidden lg:flex flex-col items-center py-3 w-11 shrink-0 border-r border-zinc-800 bg-[#121215]">
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Expand projects sidebar"
            title="Show Projects sidebar"
            className="p-2 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 transition-colors"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </aside>
      ) : (
        <aside
          aria-label="Projects sidebar"
          className="hidden lg:flex flex-col w-64 shrink-0 border-r border-zinc-800 bg-[#121215] min-h-0"
        >
          {sidebarBody}
        </aside>
      )}

      {/* Mobile / Narrow Slide-Over Drawer */}
      {isMobileOpen && (
        <div
          className="lg:hidden fixed inset-0 z-40 bg-black/70 flex"
          onClick={onCloseMobile}
        >
          <aside
            aria-label="Projects drawer"
            className="w-72 max-w-[85vw] h-full border-r border-zinc-800 bg-[#121215] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {sidebarBody}
          </aside>
        </div>
      )}
    </>
  );
};
