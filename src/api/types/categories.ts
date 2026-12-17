export type CategoryRecord = {
  _id: string;
  title: string;
  key: string;
  image?: string | null;
  description?: string | null;
  max_members: number;
  navigator_allowed: boolean;
  /** HTML undertaking shown on registration consent step */
  consent?: string | null;
  /** "active" | "inactive"; missing means active. */
  status?: string;
  /** Vehicle type id, or the populated type with its own status. */
  typeId?: { _id: string; status?: string } | string | null;
  created_at?: string;
  updated_at?: string;
};

export type ApiResponse<T> = {
  success: boolean;
  message: string;
  data: T;
};

export type GetCategoriesResponse = ApiResponse<CategoryRecord[]>;
