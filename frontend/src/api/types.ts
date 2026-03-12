export type TableSummary = {
  name: string;
  label: string;
  group: string;
  read_only: boolean;
};

export type ColumnMeta = {
  cid: number;
  name: string;
  type: string;
  notnull: boolean;
  default: string | null;
  pk: boolean;
  editable: boolean;
  list: boolean;
  required: boolean;
  fk?: { table: string; to: string };
  enum?: string[];
};

export type TableMeta = {
  name: string;
  label: string;
  group: string;
  read_only: boolean;
  default_sort: string;
  columns: ColumnMeta[];
};

export type ListResponse<T> = {
  items: T[];
  total: number;
  limit: number;
  offset: number;
  sort: string;
  q: string;
};

export type LookupItem = { id: number; label: string };
