import { AnnualScheduleType } from "@/models/types/annualSchedule";
import { ClassType } from "@/models/types/classes";
import { ColumnTypeValues, DailySchedule, DailyScheduleCell } from "@/models/types/dailySchedule";
import { SubjectType } from "@/models/types/subjects";
import { TeacherRoleValues, TeacherType } from "@/models/types/teachers";
import { getDayNumberFromDate } from "@/utils/autoSubstitution";
import { compareHebrew } from "@/utils/sort";
import { getIsraelDateComponents, getTodayDateString } from "@/utils/time";
import { getClassGradeLevel } from "@/utils/tutoringSchedule";

/**
 * Returns the current LIVE school period (1..10) ONLY if selectedDate is today
 * and current Israel clock time is within active school hours (07:30 - 16:00).
 * Otherwise returns null (e.g. at night, before school, or when viewing another day).
 */
export const getActiveLiveSchoolPeriod = (
    selectedDate?: string,
    availableHours: number[] = []
): number | null => {
    if (!selectedDate || selectedDate !== getTodayDateString()) {
        return null;
    }

    const { hour, minute } = getIsraelDateComponents();
    const totalMinutes = hour * 60 + minute;

    // Outside active school hours (before 07:30 or after 16:00) -> no live hour
    if (totalMinutes < 7 * 60 + 30 || totalMinutes >= 16 * 60) {
        return null;
    }

    let period = 1;
    if (totalMinutes < 8 * 60 + 50) period = 1;
    else if (totalMinutes < 9 * 60 + 50) period = 2;
    else if (totalMinutes < 10 * 60 + 50) period = 3;
    else if (totalMinutes < 11 * 60 + 50) period = 4;
    else if (totalMinutes < 12 * 60 + 45) period = 5;
    else if (totalMinutes < 13 * 60 + 30) period = 6;
    else if (totalMinutes < 14 * 60 + 15) period = 7;
    else if (totalMinutes < 15 * 60) period = 8;
    else if (totalMinutes < 15 * 60 + 45) period = 9;
    else period = 10;

    if (availableHours.length > 0 && !availableHours.includes(period)) {
        return null;
    }

    return period;
};

/**
 * Returns the initial school period for mobile single-column view:
 * the live period if currently active, or the first period of the day (1) as fallback.
 */
export const getCurrentSchoolPeriod = (
    selectedDate?: string,
    availableHours: number[] = []
): number => {
    const fallbackHour = availableHours.length > 0 ? availableHours[0] : 1;
    return getActiveLiveSchoolPeriod(selectedDate, availableHours) ?? fallbackHour;
};

export type DailyMapCellStatus = "normal" | "sub" | "missing" | "event" | "empty";

export interface DailyMapLessonItem {
    subjectName: string;
    teacherName: string;
    originalTeacherName?: string;
    status: DailyMapCellStatus;
}

export interface DailyMapClassRow {
    classObj: ClassType;
    shortName: string;
    cellsByHour: Record<number, DailyMapLessonItem[]>;
}

export interface NonFrontalBucketTeacher {
    teacherId: string;
    teacherName: string;
    activityLabel: string; // e.g., "שהייה", "פרטני", "חלון"
}

export interface DailySchoolMapData {
    hours: number[];
    rows: DailyMapClassRow[];
    bucketsByHour: Record<number, NonFrontalBucketTeacher[]>;
}

const isTutoringOrNonFrontalName = (name?: string): boolean => {
    if (!name) return false;
    const trimmed = name.trim();
    return (
        trimmed === "פרטני" ||
        trimmed.includes("פרטני") ||
        trimmed === "שהייה" ||
        trimmed.includes("שהייה")
    );
};

export const formatShortClassName = (name: string): string => {
    if (!name) return "";
    return name.replace(/^כיתה\s+/i, "").trim();
};

function getColumnHeader(col?: Record<string, DailyScheduleCell>) {
    if (!col) return undefined;
    return (
        col["1"]?.headerCol ||
        Object.values(col).find((c) => c?.headerCol?.type !== undefined)?.headerCol
    );
}

/**
 * Builds the complete school map for a selected date:
 * - Rows = Organic homeroom classes
 * - Columns = Hours (1..maxActiveHour)
 * - Each cell combines the baseline Annual Schedule for that day of week with any Daily Schedule overrides (missing teachers, substitutes, events).
 * - Bottom Buckets = Teachers on campus who are not teaching frontally in that hour (staying/tutoring/activity/window).
 */
export const buildDailySchoolMapData = ({
    annualScheduleTable,
    dailyDaySchedule,
    selectedDate,
    classes,
    teachers,
    subjects,
    fromHour = 1,
    toHour = 10,
}: {
    annualScheduleTable?: AnnualScheduleType[];
    dailyDaySchedule?: DailySchedule[string];
    selectedDate: string;
    classes?: ClassType[];
    teachers?: TeacherType[];
    subjects?: SubjectType[];
    fromHour?: number;
    toHour?: number;
}): DailySchoolMapData => {
    const dayNumber = getDayNumberFromDate(selectedDate);

    const classMap = new Map<string, ClassType>();
    (classes || []).forEach((c) => classMap.set(c.id, c));

    const teacherMap = new Map<string, TeacherType>();
    (teachers || []).forEach((t) => teacherMap.set(t.id, t));

    const subjectMap = new Map<string, SubjectType>();
    (subjects || []).forEach((s) => subjectMap.set(s.id, s));

    // 1. Filter and sort organic homeroom classes (exclude activity groups and "פרטני")
    const organicClasses = (classes || [])
        .filter((c) => !c.activity && !isTutoringOrNonFrontalName(c.name))
        .sort((a, b) => {
            const gradeA = getClassGradeLevel(a.name);
            const gradeB = getClassGradeLevel(b.name);
            if (gradeA !== gradeB) {
                if (gradeA > 0 && gradeB > 0) return gradeA - gradeB;
                if (gradeA > 0) return -1;
                if (gradeB > 0) return 1;
            }
            return compareHebrew(a.name, b.name);
        });

    const organicClassIds = new Set(organicClasses.map((c) => c.id));

    // 2. Index daily teacher columns by headerTeacherId and hour
    // Map: teacherId -> hour -> { colType, cell }
    const dailyByTeacherAndHour = new Map<
        string,
        Map<number, { colType: number; cell: DailyScheduleCell; headerTeacherName: string }>
    >();
    const missingTeacherIdsForDay = new Set<string>();
    const presentBlueTeacherIds = new Set<string>();
    const assignedSubByHour = new Map<number, Set<string>>(); // hour -> Set<subTeacherId>

    let maxHourWithData = Math.min(7, toHour);

    if (dailyDaySchedule) {
        Object.values(dailyDaySchedule).forEach((colData) => {
            const hdr = getColumnHeader(colData);
            if (!hdr) return;

            const colType = hdr.type;
            const headerTeacherId = hdr.headerTeacher?.id;
            const headerTeacherName = hdr.headerTeacher?.name?.trim() || "";

            if (
                headerTeacherId &&
                (colType === ColumnTypeValues.missingTeacher ||
                    colType === ColumnTypeValues.existingTeacher)
            ) {
                if (colType === ColumnTypeValues.missingTeacher) {
                    missingTeacherIdsForDay.add(headerTeacherId);
                } else {
                    presentBlueTeacherIds.add(headerTeacherId);
                }

                if (!dailyByTeacherAndHour.has(headerTeacherId)) {
                    dailyByTeacherAndHour.set(headerTeacherId, new Map());
                }
                const tHourMap = dailyByTeacherAndHour.get(headerTeacherId)!;

                Object.entries(colData).forEach(([hStr, cell]) => {
                    const h = parseInt(hStr, 10);
                    if (isNaN(h) || !cell) return;

                    tHourMap.set(h, { colType, cell, headerTeacherName });

                    if (
                        cell.classes?.length ||
                        cell.subTeacher?.id ||
                        cell.event ||
                        cell.subject?.id
                    ) {
                        if (h >= fromHour && h <= toHour) {
                            maxHourWithData = Math.max(maxHourWithData, h);
                        }
                    }

                    if (cell.subTeacher?.id) {
                        if (!assignedSubByHour.has(h)) {
                            assignedSubByHour.set(h, new Set());
                        }
                        assignedSubByHour.get(h)!.add(cell.subTeacher.id);
                    }
                });
            }
        });
    }

    // 3. Index annual schedule for this day of week
    const dayAnnualEntries = (annualScheduleTable || []).filter(
        (entry) => Number(entry.day) === Number(dayNumber)
    );

    // Track per-teacher workday bounds (minHour..maxHour) on this day to detect free windows ("חלון")
    const teacherDayBounds = new Map<string, { min: number; max: number }>();
    // Track per-teacher non-frontal activities in each hour: hour -> teacherId -> label[]
    const teacherNonFrontalByHour = new Map<number, Map<string, Set<string>>>();
    // Track which teachers are teaching a frontal class in each hour: hour -> Set<teacherId>
    const teacherFrontalByHour = new Map<number, Set<string>>();

    // Baseline annual lessons per organic class and hour:
    // classId -> hour -> Array<{ teacherId, teacherName, subjectName }>
    const classAnnualLessons = new Map<
        string,
        Map<number, Array<{ teacherId: string; teacherName: string; subjectName: string }>>
    >();
    organicClasses.forEach((c) => classAnnualLessons.set(c.id, new Map()));

    dayAnnualEntries.forEach((entry) => {
        const h = Number(entry.hour);
        if (isNaN(h) || h < fromHour || h > toHour) return;

        const tId = entry.teacherId || entry.teacher?.id;
        const cId = entry.classId || entry.class?.id;
        const sId = entry.subjectId || entry.subject?.id;

        const teacher = (tId ? teacherMap.get(tId) : undefined) || entry.teacher;
        const cls = (cId ? classMap.get(cId) : undefined) || entry.class;
        const subject = (sId ? subjectMap.get(sId) : undefined) || entry.subject;

        if (!teacher || !tId) return;

        // Update teacher workday bounds
        const curBounds = teacherDayBounds.get(tId) || { min: 99, max: -1 };
        teacherDayBounds.set(tId, {
            min: Math.min(curBounds.min, h),
            max: Math.max(curBounds.max, h),
        });

        const subjectName = subject?.name?.trim() || "";
        const className = cls?.name?.trim() || "";

        const isOrganicFrontalClass =
            Boolean(cId && organicClassIds.has(cId)) &&
            !subject?.activity &&
            !isTutoringOrNonFrontalName(subjectName);

        if (isOrganicFrontalClass && cId) {
            maxHourWithData = Math.max(maxHourWithData, h);

            const classHourMap = classAnnualLessons.get(cId)!;
            if (!classHourMap.has(h)) {
                classHourMap.set(h, []);
            }
            const list = classHourMap.get(h)!;
            if (!list.some((item) => item.teacherId === tId && item.subjectName === subjectName)) {
                list.push({
                    teacherId: tId,
                    teacherName: teacher.name,
                    subjectName: subjectName || className,
                });
            }
        } else {
            // Non-frontal annual slot (e.g., שהייה, פרטני, ישיבת צוות, קבוצת עבודה)
            if (!teacherNonFrontalByHour.has(h)) {
                teacherNonFrontalByHour.set(h, new Map());
            }
            const hourMap = teacherNonFrontalByHour.get(h)!;
            if (!hourMap.has(tId)) {
                hourMap.set(tId, new Set());
            }
            const label = subjectName || className || "שהייה";
            hourMap.get(tId)!.add(label);
        }
    });

    // Determine visible hours range (at least 1..7 or fromHour..maxHourWithData)
    const lastHour = Math.min(toHour, Math.max(fromHour + 5, maxHourWithData));
    const hours: number[] = [];
    for (let h = fromHour; h <= lastHour; h++) {
        hours.push(h);
    }

    // 4. Build class rows by merging baseline annual schedule + daily overrides
    const rows: DailyMapClassRow[] = organicClasses.map((cls) => {
        const cellsByHour: Record<number, DailyMapLessonItem[]> = {};
        const classHourMap = classAnnualLessons.get(cls.id);

        hours.forEach((h) => {
            const baselineLessons = classHourMap?.get(h) || [];
            const cellItems: DailyMapLessonItem[] = [];
            const handledTeacherIds = new Set<string>();

            // A. Check each baseline annual lesson against daily overrides
            baselineLessons.forEach((base) => {
                handledTeacherIds.add(base.teacherId);
                const dailyOverride = dailyByTeacherAndHour.get(base.teacherId)?.get(h);

                if (!dailyOverride) {
                    // Unchanged regular lesson
                    if (!teacherFrontalByHour.has(h)) teacherFrontalByHour.set(h, new Set());
                    teacherFrontalByHour.get(h)!.add(base.teacherId);

                    cellItems.push({
                        subjectName: base.subjectName,
                        teacherName: base.teacherName,
                        status: "normal",
                    });
                    return;
                }

                const { colType, cell } = dailyOverride;
                const overrideSubject = cell.subject?.name?.trim() || base.subjectName;
                const subName = cell.subTeacher?.name?.trim();
                const eventText = cell.event?.trim();

                if (colType === ColumnTypeValues.missingTeacher) {
                    // Original teacher is absent in this slot
                    if (subName) {
                        if (cell.subTeacher?.id) {
                            if (!teacherFrontalByHour.has(h)) teacherFrontalByHour.set(h, new Set());
                            teacherFrontalByHour.get(h)!.add(cell.subTeacher.id);
                        }
                        cellItems.push({
                            subjectName: overrideSubject,
                            teacherName: subName,
                            originalTeacherName: base.teacherName,
                            status: "sub",
                        });
                    } else if (eventText) {
                        cellItems.push({
                            subjectName: overrideSubject,
                            teacherName: eventText,
                            originalTeacherName: base.teacherName,
                            status: "event",
                        });
                    } else {
                        cellItems.push({
                            subjectName: overrideSubject,
                            teacherName: `חסר מורה (${base.teacherName})`,
                            originalTeacherName: base.teacherName,
                            status: "missing",
                        });
                    }
                } else if (colType === ColumnTypeValues.existingTeacher) {
                    // Present teacher with a schedule modification
                    const cellHasThisClass = (cell.classes || []).some((c) => c.id === cls.id);
                    if (cell.classes && cell.classes.length > 0 && !cellHasThisClass) {
                        // Teacher was moved to a different class/activity in this hour
                        return;
                    }
                    if (subName) {
                        if (cell.subTeacher?.id) {
                            if (!teacherFrontalByHour.has(h)) teacherFrontalByHour.set(h, new Set());
                            teacherFrontalByHour.get(h)!.add(cell.subTeacher.id);
                        }
                        cellItems.push({
                            subjectName: overrideSubject,
                            teacherName: subName,
                            originalTeacherName: base.teacherName,
                            status: "sub",
                        });
                    } else if (eventText) {
                        cellItems.push({
                            subjectName: overrideSubject,
                            teacherName: eventText,
                            originalTeacherName: base.teacherName,
                            status: "event",
                        });
                    } else {
                        if (!teacherFrontalByHour.has(h)) teacherFrontalByHour.set(h, new Set());
                        teacherFrontalByHour.get(h)!.add(base.teacherId);

                        cellItems.push({
                            subjectName: overrideSubject,
                            teacherName: base.teacherName,
                            status: "normal",
                        });
                    }
                }
            });

            // B. Also check if any daily column explicitly added this class in this hour (not in baseline)
            dailyByTeacherAndHour.forEach((tHourMap, tId) => {
                if (handledTeacherIds.has(tId)) return;
                const entry = tHourMap.get(h);
                if (!entry) return;
                const { colType, cell, headerTeacherName } = entry;
                const matchesClass = (cell.classes || []).some((c) => c.id === cls.id);
                if (!matchesClass) return;

                const subjectName = cell.subject?.name?.trim() || "";
                if (isTutoringOrNonFrontalName(subjectName)) return;

                const subName = cell.subTeacher?.name?.trim();
                const eventText = cell.event?.trim();

                if (colType === ColumnTypeValues.missingTeacher) {
                    if (subName) {
                        if (cell.subTeacher?.id) {
                            if (!teacherFrontalByHour.has(h)) teacherFrontalByHour.set(h, new Set());
                            teacherFrontalByHour.get(h)!.add(cell.subTeacher.id);
                        }
                        cellItems.push({
                            subjectName,
                            teacherName: subName,
                            originalTeacherName: headerTeacherName,
                            status: "sub",
                        });
                    } else if (eventText) {
                        cellItems.push({
                            subjectName,
                            teacherName: eventText,
                            originalTeacherName: headerTeacherName,
                            status: "event",
                        });
                    } else {
                        cellItems.push({
                            subjectName,
                            teacherName: `חסר מורה (${headerTeacherName})`,
                            originalTeacherName: headerTeacherName,
                            status: "missing",
                        });
                    }
                } else if (colType === ColumnTypeValues.existingTeacher) {
                    const effectiveTeacher = subName || eventText || headerTeacherName;
                    const activeId = cell.subTeacher?.id || tId;
                    if (!teacherFrontalByHour.has(h)) teacherFrontalByHour.set(h, new Set());
                    teacherFrontalByHour.get(h)!.add(activeId);

                    cellItems.push({
                        subjectName,
                        teacherName: effectiveTeacher,
                        originalTeacherName: subName ? headerTeacherName : undefined,
                        status: subName ? "sub" : "normal",
                    });
                }
            });

            cellsByHour[h] = cellItems;
        });

        return {
            classObj: cls,
            shortName: formatShortClassName(cls.name),
            cellsByHour,
        };
    });

    // 5. Build Non-Frontal Bucket per Hour (teachers on campus who are not teaching frontally in hour h)
    const bucketsByHour: Record<number, NonFrontalBucketTeacher[]> = {};

    hours.forEach((h) => {
        const frontalSet = teacherFrontalByHour.get(h) || new Set<string>();
        const subSet = assignedSubByHour.get(h) || new Set<string>();
        const nonFrontalMap = teacherNonFrontalByHour.get(h);
        const bucket: NonFrontalBucketTeacher[] = [];

        (teachers || []).forEach((teacher) => {
            if (teacher.isPaused) return;
            if (teacher.role !== TeacherRoleValues.REGULAR) return;

            // Check if teacher is absent in this hour
            const dailyEntry = dailyByTeacherAndHour.get(teacher.id)?.get(h);
            if (dailyEntry?.colType === ColumnTypeValues.missingTeacher) {
                // If the teacher has a missing column and this hour has content (or full day absence), they are absent
                const cell = dailyEntry.cell;
                if (cell.classes?.length || cell.subject || cell.subTeacher || cell.event) {
                    return;
                }
            }
            if (missingTeacherIdsForDay.has(teacher.id) && !presentBlueTeacherIds.has(teacher.id)) {
                // Check if all lessons of this missing teacher are absent today
                const tHourMap = dailyByTeacherAndHour.get(teacher.id);
                const hasAnyMissingCell = tHourMap
                    ? Array.from(tHourMap.values()).some(
                          (v) =>
                              v.colType === ColumnTypeValues.missingTeacher &&
                              (v.cell.classes?.length || v.cell.subject)
                      )
                    : false;
                if (hasAnyMissingCell) return;
            }

            // Skip if currently teaching frontally or subbing
            if (frontalSet.has(teacher.id) || subSet.has(teacher.id)) return;

            const bounds = teacherDayBounds.get(teacher.id);
            const nonFrontalLabels = nonFrontalMap?.get(teacher.id);

            if (nonFrontalLabels && nonFrontalLabels.size > 0) {
                bucket.push({
                    teacherId: teacher.id,
                    teacherName: teacher.name,
                    activityLabel: Array.from(nonFrontalLabels).join(", "),
                });
            } else if (bounds && h > bounds.min && h < bounds.max) {
                // Teacher is on campus (between their first and last lesson of the day) in a free window
                bucket.push({
                    teacherId: teacher.id,
                    teacherName: teacher.name,
                    activityLabel: "חלון",
                });
            }
        });

        bucket.sort((a, b) => compareHebrew(a.teacherName, b.teacherName));
        bucketsByHour[h] = bucket;
    });

    return {
        hours,
        rows,
        bucketsByHour,
    };
};
