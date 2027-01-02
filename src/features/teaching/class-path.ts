export type ClassTab = "students" | "attendance" | "marks";
export type BasePath = `/${string}`;

type ClassPlace = {
  tab?: ClassTab;
  /** Attendance: take or change the register of this lesson. */
  lesson?: string;
  /** Attendance: open this register, or "new" for an empty one. */
  register?: string;
  /** Marks: enter the scores of this test. */
  test?: string;
};

/** The address of one class. The office and the lecturer area use the same pages under different base paths. */
export function classPath(basePath: BasePath, classId: string, place: ClassPlace = {}): BasePath {
  return `${basePath}?${new URLSearchParams({ class: classId, ...place })}`;
}
