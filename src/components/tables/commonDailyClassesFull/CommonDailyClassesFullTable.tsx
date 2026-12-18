"use client";

//
//  Used in Public Portal (school-changes-full) and Manager daily-build preview.
//  Displays the daily changes PER CLASS, omitting regular unchanged lessons and activity groups.
//

import React, { useMemo, useRef, useLayoutEffect, useState } from "react";
import { DailySchedule } from "@/models/types/dailySchedule";
import { sortClassNames, buildClassSchedule, calculateVisibleRowsForClasses } from "@/utils/dailyClassSchedule";
import { ClassColor } from "@/style/root";
import { useOptionalMainContext } from "@/context/MainContext";
import { useOptionalPortalContext } from "@/context/PortalContext";
import { AppType } from "@/models/types";
import styles from "../commonDailySchoolFull/CommonDailySchoolFullTable.module.css";

type CommonDailyClassesFullTableProps = {
    mainDailyTable: DailySchedule;
    selectedDate: string;
    fromHour?: number;
    toHour?: number;
    EmptyTable?: React.FC<{ date?: string; text?: string }>;
    emptyText?: string;
    appType?: AppType;
};

const CommonDailyClassesFullTable: React.FC<CommonDailyClassesFullTableProps> = ({
    mainDailyTable,
    selectedDate,
    fromHour = 1,
    toHour = 10,
    EmptyTable,
    emptyText,
    appType = "private",
}) => {
    const schedule = mainDailyTable[selectedDate];
    const mainCtx = useOptionalMainContext();
    const portalCtx = useOptionalPortalContext();
    const dbClasses = mainCtx?.classes || portalCtx?.classes || [];

    // Build class-based schedule using shared utility (with complete dependencies)
    const classSchedule = useMemo(() => {
        return buildClassSchedule(schedule, dbClasses, appType);
    }, [schedule, dbClasses, appType]);

    // Sorted class names for columns (only classes with changes)
    const sortedClassNames = useMemo(() => {
        return sortClassNames(Object.keys(classSchedule));
    }, [classSchedule]);

    // Calculate visible rows using shared utility
    const rows = useMemo(() => {
        return calculateVisibleRowsForClasses(
            classSchedule,
            sortedClassNames,
            fromHour,
            toHour,
            schedule,
            []
        );
    }, [classSchedule, sortedClassNames, fromHour, toHour, schedule]);

    const bodyRef = useRef<HTMLDivElement>(null);
    const [scrollbarWidth, setScrollbarWidth] = useState(0);

    useLayoutEffect(() => {
        const measureScrollbar = () => {
            if (bodyRef.current) {
                const width = bodyRef.current.offsetWidth - bodyRef.current.clientWidth;
                setScrollbarWidth((prev) => (prev !== width ? width : prev));
            }
        };

        measureScrollbar();
        window.addEventListener("resize", measureScrollbar);

        const observer = new ResizeObserver(measureScrollbar);
        if (bodyRef.current) {
            observer.observe(bodyRef.current);
        }

        return () => {
            window.removeEventListener("resize", measureScrollbar);
            observer.disconnect();
        };
    }, []);

    // Handle empty state
    if (!schedule || sortedClassNames.length === 0) {
        if (EmptyTable) {
            return <EmptyTable date={selectedDate} text={emptyText} />;
        }
        return null;
    }

    const totalCols = sortedClassNames.length;
    const isFewCols = totalCols < 4;
    const isManyCols = totalCols > 8;

    const containerClasses = [
        styles.container,
        isFewCols ? styles.fewCols : "",
        isManyCols ? styles.manyCols : "",
    ]
        .filter(Boolean)
        .join(" ");

    const gridStyle = {
        "--num-cols": totalCols,
    } as React.CSSProperties;

    return (
        <div className={containerClasses}>
            {/* Header Row */}
            <div
                className={styles.headerRow}
                style={{
                    ...gridStyle,
                    paddingLeft: `${scrollbarWidth}px`,
                }}
            >
                <div className={styles.rowNumberHeader}></div>
                <div /> {/* 2px Spacer */}
                {sortedClassNames.map((className) => (
                    <div
                        key={className}
                        className={styles.headerCell}
                        style={{
                            backgroundColor: ClassColor,
                        }}
                    >
                        <div className={styles.headerContent}>
                            <span className={styles.headerText} title={className}>
                                {className}
                            </span>
                        </div>
                    </div>
                ))}
            </div>

            {/* Body Rows Container */}
            <div className={styles.bodyContainer} ref={bodyRef}>
                {rows.map((row) => (
                    <div key={row} className={styles.row} style={gridStyle}>
                        <div className={styles.rowNumberCell}>
                            <span className={styles.rowNumberCircle}>{row}</span>
                        </div>
                        <div className={styles.spacerCell} />
                        {sortedClassNames.map((className) => {
                            const entries = classSchedule[className]?.[row] || [];
                            const isEmpty = entries.length === 0;

                            if (isEmpty) {
                                return <div key={`${className}-${row}`} className={styles.cell} />;
                            }

                            const isMissing = entries.some((e) => e.isMissing || e.teacherName === "אין ממלא מקום");
                            const teacherText = entries
                                .map((e) => e.teacherName)
                                .filter(Boolean)
                                .join(" / ");
                            const replacedTeachers = Array.from(
                                new Set(
                                    entries
                                        .filter((e) => e.originalTeacherName && e.originalTeacherName !== e.teacherName)
                                        .map((e) => e.originalTeacherName!.trim())
                                        .filter(Boolean)
                                )
                            );
                            const replacedTeacherText =
                                replacedTeachers.length > 0
                                    ? replacedTeachers.map((name) => `במקום ${name}`).join(" / ")
                                    : "";
                            const subjectText = entries
                                .map((e) => e.subjectName)
                                .filter(Boolean)
                                .join(" / ");

                            return (
                                <div
                                    key={`${className}-${row}`}
                                    className={`${styles.cell} ${isMissing ? styles.cellMissing : ""}`}
                                >
                                    <div className={styles.cellContent}>
                                        {teacherText && (
                                            <span
                                                className={
                                                    isMissing ? styles.missingText : styles.subText
                                                }
                                            >
                                                {teacherText}
                                            </span>
                                        )}
                                        {replacedTeacherText && (
                                            <span className={styles.detailText}>
                                                {replacedTeacherText}
                                            </span>
                                        )}
                                        {subjectText && (
                                            <span className={styles.detailText}>
                                                {subjectText}
                                            </span>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                ))}
            </div>
        </div>
    );
};

export default CommonDailyClassesFullTable;
