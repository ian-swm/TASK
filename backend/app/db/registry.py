from __future__ import annotations

from dataclasses import dataclass, field


@dataclass(frozen=True)
class LookupConfig:
    id_column: str
    label_sql: str


@dataclass(frozen=True)
class TableConfig:
    name: str
    label: str
    group: str
    read_only: bool = False
    default_sort: str = "-id"
    search_columns: tuple[str, ...] = ()
    enums: dict[str, list[str]] = field(default_factory=dict)
    required_columns: tuple[str, ...] = ()
    create_defaults: dict[str, object] = field(default_factory=dict)
    lookup: LookupConfig | None = None
    extra_readonly_columns: tuple[str, ...] = ()
    preferred_list_columns: tuple[str, ...] = ()

    def editable_columns(self, columns: list[dict]) -> set[str]:
        readonly = {"id", "created_at"} | set(self.extra_readonly_columns)
        return {c["name"] for c in columns if c["name"] not in readonly and not c.get("pk")}

    def list_columns(self, columns: list[dict]) -> set[str]:
        if self.preferred_list_columns:
            existing = {c["name"] for c in columns}
            return set([c for c in self.preferred_list_columns if c in existing])
        return {c["name"] for c in columns}


# Curated table metadata for the UI + CRUD endpoints.
#
# Kenobi template default: only the auth/user table exists.
# Projects add their own tables by:
# 1) adding a migration in `db/migrations/`
# 2) adding a TableConfig entry here so the UI can display it
TABLES: dict[str, TableConfig] = {
    "people": TableConfig(
        name="people",
        label="People",
        group="Admin",
        read_only=True,  # use /api/auth/* for creation + PIN handling
        search_columns=("username", "first_name", "last_name", "display_name", "permission_level"),
        enums={"permission_level": ["admin", "manager", "contributor"]},
        lookup=LookupConfig(
            id_column="id",
            label_sql=(
                "coalesce(nullif(trim(coalesce(first_name,'') || ' ' || coalesce(last_name,'')),''),"
                " nullif(trim(coalesce(display_name,'')),''), username)"
                " || ' (' || coalesce(permission_level,'standard') || ')'"
            ),
        ),
        preferred_list_columns=(
            "id",
            "username",
            "first_name",
            "last_name",
            "permission_level",
            "manager_id",
            "is_active",
            "created_at",
        ),
    ),
    "todo_lists": TableConfig(
        name="todo_lists",
        label="To-Do Lists",
        group="To-Do",
        search_columns=("name",),
        required_columns=("name", "owner_id"),
        create_defaults={"source": "manual"},
        lookup=LookupConfig(id_column="id", label_sql="name || ' (#' || id || ')'"),
        extra_readonly_columns=("updated_at", "source", "source_document_id"),
        preferred_list_columns=(
            "id",
            "name",
            "owner_id",
            "is_personal",
            "created_at",
            "updated_at",
        ),
    ),
    "projects": TableConfig(
        name="projects",
        label="Projects",
        group="To-Do",
        # Existing schema in the shared DB uses `definition` (not `description`),
        # plus optional `parent_id` and `sort_order`. We also expose `color`.
        search_columns=("name", "definition"),
        required_columns=("name",),
        lookup=LookupConfig(
            id_column="id",
            label_sql="name || coalesce(' — ' || nullif(trim(coalesce(definition,'')),''),'')",
        ),
        preferred_list_columns=(
            "id",
            "name",
            "definition",
            "color",
            "sort_order",
        ),
    ),
    "tasks": TableConfig(
        name="tasks",
        label="Tasks",
        group="To-Do",
        search_columns=("description", "progress_notes"),
        enums={
            "priority": ["low", "medium", "high", "urgent"],
            "status": ["not_started", "in_progress", "done", "cancelled"],
        },
        required_columns=("list_id", "owner_id", "description", "status"),
        create_defaults={"status": "not_started"},
        lookup=LookupConfig(id_column="id", label_sql="description"),
        extra_readonly_columns=("updated_at", "duration_minutes"),
        preferred_list_columns=(
            "id",
            "list_id",
            "owner_id",
            "is_personal",
            "project_id",
            "sub_owner",
            "description",
            "due_date",
            "priority",
            "status",
            "progress_notes",
            "do_today_position",
            "created_at",
            "updated_at",
        ),
    ),
    "task_relations": TableConfig(
        name="task_relations",
        label="Task Relations",
        group="To-Do",
        enums={"relation_type": ["duplicate", "related", "blocks"]},
        required_columns=("task_id", "related_task_id", "relation_type"),
        lookup=LookupConfig(
            id_column="id",
            label_sql="'Task ' || task_id || ' → ' || relation_type || ' → ' || related_task_id",
        ),
        preferred_list_columns=(
            "id",
            "task_id",
            "related_task_id",
            "relation_type",
            "created_at",
        ),
    ),
    "imported_documents": TableConfig(
        name="imported_documents",
        label="Imported Documents",
        group="To-Do",
        search_columns=("original_filename",),
        enums={"status": ["pending", "processing", "completed", "failed"]},
        required_columns=("uploaded_by_id", "original_filename", "status"),
        create_defaults={"status": "pending"},
        lookup=LookupConfig(id_column="id", label_sql="original_filename || ' (#' || id || ')'"),
        extra_readonly_columns=("stored_path", "extracted_tasks_json"),
        preferred_list_columns=(
            "id",
            "uploaded_by_id",
            "original_filename",
            "status",
            "mime_type",
            "created_at",
            "processed_at",
        ),
    ),
}


def table_config(table: str) -> TableConfig | None:
    return TABLES.get(table)


def list_tables() -> list[dict]:
    # stable ordering by group then label
    items = list(TABLES.values())
    items.sort(key=lambda t: (t.group, t.label))
    return [
        {"name": t.name, "label": t.label, "group": t.group, "read_only": t.read_only}
        for t in items
    ]

