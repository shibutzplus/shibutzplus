"use client";

import React, { useMemo, useState, useEffect } from "react";
import { DailySchedule } from "@/models/types/dailySchedule";
import { useMainContext } from "@/context/MainContext";
import { ClassColor } from "@/style/root";
import {
    buildDailySchoolMapData,
    DailyMapLessonItem,
    getActiveLiveSchoolPeriod,
} from "@/utils/dailySchoolMapUtils";
import styles from "./DailyAllClassesMatrix.module.css";

type DailyAllClassesMatrixProps = {
    mainDailyTable: DailySchedule;
    selectedDate: string;
    fromHour?: number;
    toHour?: number;
};

const DailyAllClassesMatrix: React.FC<DailyAllClassesMatrixProps> = ({
    mainDailyTable,
    selectedDate,
    fromHour = 1,
    toHour = 10,
}) => {
    const { classes, teachers, subjects, annualScheduleTable } = useMainContext();
    const dailyDaySchedule = mainDailyTable?.[selectedDate];

    const mapData = useMemo(() => {
        return buildDailySchoolMapData({
            annualScheduleTable,
            dailyDaySchedule,
            selectedDate,
            classes,
            teachers,
            subjects,
            fromHour,
            toHour,
        });
    }, [
        annualScheduleTable,
        dailyDaySchedule,
        selectedDate,
        classes,
        teachers,
        subjects,
        fromHour,
        toHour,
    ]);

    const [highlightedHour, setHighlightedHour] = useState<number | null>(() =>
        getActiveLiveSchoolPeriod(selectedDate, mapData.hours)
    );
    const [hasManualHourSelection, setHasManualHourSelection] = useState(false);

    useEffect(() => {
        setHasManualHourSelection(false);
        setHighlightedHour(getActiveLiveSchoolPeriod(selectedDate, mapData.hours));
    }, [selectedDate]);

    useEffect(() => {
        if (mapData.hours.length === 0 || hasManualHourSelection) return;
        setHighlightedHour(getActiveLiveSchoolPeriod(selectedDate, mapData.hours));
    }, [mapData.hours, selectedDate, hasManualHourSelection]);

    const handleHourClick = (hour: number) => {
        setHasManualHourSelection(true);
        setHighlightedHour((prev) => (prev === hour ? null : hour));
    };

    const renderCell = (items: DailyMapLessonItem[]) => {
        if (!items || items.length === 0) {
            return <div className={styles.cellInner} />;
        }

        if (items.length === 1) {
            const item = items[0];
            return (
                <div className={styles.cellInner}>
                    {item.status === "sub" && (
                        <div className={styles.subCornerRibbon}>
                            <span className={styles.subCornerText}>מ״מ</span>
                        </div>
                    )}
                    {item.status === "missing" ? (
                        <div
                            className={styles.missingText}
                            title={
                                item.originalTeacherName
                                    ? `אין ממלא מקום (${item.originalTeacherName})`
                                    : "אין ממלא מקום"
                            }
                        >
                            אין ממלא מקום
                        </div>
                    ) : (
                        <div
                            className={styles.teacherText}
                            title={
                                item.originalTeacherName && item.status === "sub"
                                    ? `${item.teacherName} (במקום ${item.originalTeacherName})`
                                    : item.teacherName
                            }
                        >
                            {item.teacherName}
                        </div>
                    )}
                    {item.status === "sub" && item.originalTeacherName && (
                        <div className={styles.insteadText}>
                            במקום {item.originalTeacherName}
                        </div>
                    )}
                    {item.subjectName && (
                        <div className={styles.subjectText} title={item.subjectName}>
                            {item.subjectName}
                        </div>
                    )}
                </div>
            );
        }

        return (
            <div className={styles.cellInner}>
                <div className={styles.multiLessonStack}>
                    {items.map((item, idx) => (
                        <div key={idx} className={styles.multiLessonItem}>
                            <span
                                className={
                                    item.status === "missing"
                                        ? styles.missingTextInline
                                        : styles.teacherTextInline
                                }
                                title={`${item.teacherName} (${item.subjectName})`}
                            >
                                {item.status === "missing" ? "אין ממלא מקום" : item.teacherName}
                            </span>
                            {item.status === "sub" && (
                                <span className={styles.subBadgeInline}>מ״מ</span>
                            )}
                            {item.subjectName && (
                                <span className={styles.subjectTextInline} title={item.subjectName}>
                                    {item.subjectName}
                                </span>
                            )}
                        </div>
                    ))}
                </div>
            </div>
        );
    };

    return (
        <div className={styles.board}>
            <table className={styles.matrixTable}>
                <colgroup>
                    <col className={styles.hourColWidth} />
                    {mapData.rows.map((row) => (
                        <col key={`col_${row.classObj.id}`} className={styles.classDataColWidth} />
                    ))}
                    <col className={styles.bucketColWidth} />
                </colgroup>
                <thead>
                    <tr>
                        <th className={`${styles.thCell} ${styles.stickyHourCol}`}>
                            <div className={styles.rowNumberHeader} />
                        </th>
                        {mapData.rows.map((row) => (
                            <th key={`th_${row.classObj.id}`} className={styles.thCell}>
                                <div
                                    className={styles.classColumnHeaderBox}
                                    style={{ backgroundColor: ClassColor }}
                                    title={row.classObj.name}
                                >
                                    <span>{row.classObj.name}</span>
                                </div>
                            </th>
                        ))}
                        <th className={styles.thCell}>
                            <div
                                className={styles.classColumnHeaderBox}
                                style={{ backgroundColor: ClassColor }}
                            >
                                <span>קבוצות עבודה</span>
                            </div>
                        </th>
                    </tr>
                </thead>
                <tbody>
                    {mapData.hours.map((h) => {
                        const isHighlighted = h === highlightedHour;
                        const bucketList = mapData.bucketsByHour[h] || [];
                        return (
                            <tr key={`hour_${h}`}>
                                <td
                                    className={`${styles.tdClassCell} ${styles.stickyHourCol} ${isHighlighted ? styles.tdClassSelected : ""
                                        }`}
                                    onClick={() => handleHourClick(h)}
                                >
                                    <span className={styles.hourCircle}>{h}</span>
                                </td>
                                {mapData.rows.map((row) => {
                                    const items = row.cellsByHour[h] || [];
                                    const hasMissing = items.some((i) => i.status === "missing");
                                    return (
                                        <td
                                            key={`${h}_${row.classObj.id}`}
                                            className={`${styles.tdCell} ${hasMissing
                                                    ? styles.tdCellMissing
                                                    : isHighlighted
                                                        ? styles.tdSelectedCol
                                                        : ""
                                                }`}
                                        >
                                            {renderCell(items)}
                                        </td>
                                    );
                                })}
                                <td
                                    className={`${styles.bucketTdCell} ${isHighlighted ? styles.bucketTdSelected : ""
                                        }`}
                                >
                                    <div className={styles.bucketCard}>
                                        {bucketList.length > 0 ? (
                                            <div className={styles.bucketItemsList}>
                                                {bucketList.map((t) => (
                                                    <div
                                                        key={t.teacherId}
                                                        className={styles.bucketPill}
                                                        title={`${t.teacherName} (${t.activityLabel})`}
                                                    >
                                                        <span className={styles.bucketPillName}>
                                                            {t.teacherName}
                                                        </span>{" "}
                                                        <span className={styles.bucketPillType}>
                                                            ({t.activityLabel})
                                                        </span>
                                                    </div>
                                                ))}
                                            </div>
                                        ) : (
                                            <div className={styles.bucketEmptyText}>—</div>
                                        )}
                                    </div>
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </div>
    );
};

export default DailyAllClassesMatrix;
