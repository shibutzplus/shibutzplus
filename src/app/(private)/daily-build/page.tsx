"use client";

import React, { useState } from "react";
import { NextPage } from "next";
import { useMainContext } from "@/context/MainContext";
import { useDailyTableContext } from "@/context/DailyTableContext";
import { TeacherTableProvider, useTeacherTableContext } from "@/context/TeacherTableContext";
import Preloader from "@/components/ui/Preloader/Preloader";
import SlidingPanel from "@/components/ui/SlidingPanel/SlidingPanel";
import FullScreenContainer from "@/components/layout/pageLayouts/FullScreenLayout/FullScreenContainer";
import CommonDailySchoolFullTable from "@/components/tables/commonDailySchoolFull/CommonDailySchoolFullTable";
import CommonDailyClassesFullTable from "@/components/tables/commonDailyClassesFull/CommonDailyClassesFullTable";
import DailyAllClassesMatrix from "@/components/tables/commonDailyClassesFull/DailyAllClassesMatrix";
import MngrDailyBldTable from "@/components/tables/mngrDailyBld/MngrDailyBldTable/MngrDailyBldTable";
import TeacherDailyChangesTable from "@/components/tables/teacherDailyChanges/TeacherDailyChangesTable/TeacherDailyChangesTable";
import TeacherCommentsPanelContent, { CommentPanelData } from "@/components/tables/teacherDailyChanges/TeacherCommentsPanelContent/TeacherCommentsPanelContent";
import { buildClassSchedule } from "@/utils/dailyClassSchedule";
import { DAYS_OF_WEEK_FORMAT } from "@/utils/time";
import styles from "./DailySchedule.module.css";
import { TeacherType } from "@/models/types/teachers";
import { useEffect } from "react";
import { useSession } from "next-auth/react";
import { usePopup } from "@/context/PopupContext";
import MsgPopup from "@/components/popups/MsgPopup/MsgPopup";
import { PortalType } from "@/models/types";

const DailyScheduleContent: React.FC = () => {
    const { isLoading, selectedDate, mainDailyTable, isPreviewMode, previewType, setPreviewType, togglePreviewMode } =
        useDailyTableContext();
    const { settings, classes: mainClasses } = useMainContext();
    const { openPopup } = usePopup();
    const { fetchTeacherScheduleDate, resetSchedule } = useTeacherTableContext();
    const [isPanelOpen, setIsPanelOpen] = useState<boolean>(false);
    const [panelMode, setPanelMode] = useState<"schedule" | "comments">("schedule");
    const [teacher, setTeacher] = useState<TeacherType>();
    const [commentPanelData, setCommentPanelData] = useState<CommentPanelData | null>(null);
    const [classesFilterMode, setClassesFilterMode] = useState<"changes" | "all">("changes");
    const { setMainDailyTable } = useDailyTableContext();

    const handleTeacherClick = async (teacher: TeacherType) => {
        setTeacher(teacher);
        setPanelMode("schedule");
        setIsPanelOpen(true);
    };

    const handleCommentsClick = (data: CommentPanelData) => {
        setCommentPanelData(data);
        setPanelMode("comments");
        setIsPanelOpen(true);
    };

    const handlePreviewTeacherClick = async (teacher: TeacherType) => {
        resetSchedule();
        setTeacher(teacher);
        setIsPanelOpen(true);
        await fetchTeacherScheduleDate(teacher, selectedDate);
    };


    const { data: session } = useSession();

    useEffect(() => {
        const isDemo = session?.user?.isDemo;
        if (isDemo) {
            const hasShown = sessionStorage.getItem("welcomeToastShown");
            if (!hasShown) {
                openPopup(
                    "msgPopup",
                    "S",
                    <MsgPopup
                        message={
                            <div style={{ textAlign: "right" }}>
                                <p style={{ fontWeight: "bold", marginBottom: "20px", fontSize: "24px" }}>ברוכים הבאים לשיבוץ+</p>
                                <p style={{ marginBottom: "10px" }}>
                                    אתם נמצאים במצב &quot;התנסות&quot; בבית ספר לדוגמה.
                                </p>
                            </div>
                        }
                    />
                );
                sessionStorage.setItem("welcomeToastShown", "true");
            }
        }
    }, [session, openPopup]);

    const schedule = mainDailyTable?.[selectedDate];
    const hasClassChanges = React.useMemo(() => {
        if (!schedule) return false;
        const classSchedule = buildClassSchedule(schedule, mainClasses, "private");
        return Object.keys(classSchedule).length > 0;
    }, [schedule, mainClasses]);

    const canSwitchToClasses = hasClassChanges || (mainClasses && mainClasses.length > 0);
    const showClasses = previewType === "classes" && canSwitchToClasses;

    const previewDayLabel = React.useMemo(() => {
        if (!selectedDate) return "";
        const [y, m, d] = selectedDate.split("-").map(Number);
        if (!y || !m || !d) return "";
        const dayIdx = new Date(y, m - 1, d).getDay();
        return DAYS_OF_WEEK_FORMAT[dayIdx] ?? "";
    }, [selectedDate]);

    const previewTypeTopBar = canSwitchToClasses ? (
        <div className={styles.previewTabs} role="tablist" aria-label="סוג תצוגה">
            <button
                type="button"
                role="tab"
                aria-selected={!showClasses}
                className={`${styles.previewTabBtn} ${!showClasses ? styles.previewTabBtnActive : ""}`}
                onClick={() => setPreviewType("teachers")}
            >
                לפי מורים
            </button>
            <button
                type="button"
                role="tab"
                aria-selected={showClasses}
                className={`${styles.previewTabBtn} ${showClasses ? styles.previewTabBtnActive : ""}`}
                onClick={() => setPreviewType("classes")}
            >
                לפי כיתות
            </button>
        </div>
    ) : null;

    const classesTopBar = showClasses ? (
        <label className={styles.fullScheduleSwitchWrap}>
            <span className={styles.fullScheduleSwitchLabel}>מערכת מלאה</span>
            <button
                type="button"
                role="switch"
                aria-checked={classesFilterMode === "all"}
                className={`${styles.switchTrack} ${classesFilterMode === "all" ? styles.switchTrackOn : ""}`}
                onClick={() =>
                    setClassesFilterMode((prev) => (prev === "all" ? "changes" : "all"))
                }
            >
                <span
                    className={`${styles.switchKnob} ${classesFilterMode === "all" ? styles.switchKnobOn : ""}`}
                />
            </button>
        </label>
    ) : null;

    if (isLoading)
        return (
            <div
                style={{
                    position: "absolute",
                    top: "40%",
                    left: "50%",
                    transform: "translate(-50%, -50%)",
                }}
            >
                <Preloader />
            </div>
        );

    return (
        <section className={styles.container}>
            {isPreviewMode ? (
                <FullScreenContainer
                    onExit={() => togglePreviewMode()}
                    isSwitched={showClasses}
                    isLoading={isLoading}
                    topBarTitle={
                        <>
                            <span>תצוגה מקדימה</span>
                            {previewDayLabel && (
                                <span className={styles.previewDateSub}>({previewDayLabel})</span>
                            )}
                        </>
                    }
                    topBarRightContent={previewTypeTopBar}
                    topBarContent={classesTopBar}
                >
                    {showClasses ? (
                        classesFilterMode === "all" ? (
                            <DailyAllClassesMatrix
                                mainDailyTable={mainDailyTable}
                                selectedDate={selectedDate}
                                fromHour={settings?.fromHour}
                                toHour={settings?.toHour}
                            />
                        ) : hasClassChanges ? (
                            <CommonDailyClassesFullTable
                                mainDailyTable={mainDailyTable}
                                selectedDate={selectedDate}
                                fromHour={settings?.fromHour}
                                toHour={settings?.toHour}
                            />
                        ) : (
                            <div className={styles.emptyPreviewMsg}>אין שינויים בכיתות ביום זה</div>
                        )
                    ) : (
                        <CommonDailySchoolFullTable
                            mainDailyTable={mainDailyTable}
                            selectedDate={selectedDate}
                            fromHour={settings?.fromHour}
                            toHour={settings?.toHour}
                            onTeacherClick={handlePreviewTeacherClick}
                        />
                    )}
                </FullScreenContainer>
            ) : (
                <>
                    {/* Edit table — hidden on print cause we want to display automatically the full screen table on print */}
                    <div className={styles.noPrint}>
                        <MngrDailyBldTable
                            mainDailyTable={mainDailyTable}
                            selectedDate={selectedDate}
                            onTeacherClick={handleTeacherClick}
                            onCommentsClick={handleCommentsClick}
                        />
                    </div>

                    {/* Full-screen table — shown only on print, only when there is data */}
                    {mainDailyTable?.[selectedDate] && Object.keys(mainDailyTable[selectedDate]).length > 0 && (
                        <div className={styles.printOnly}>
                            <CommonDailySchoolFullTable
                                mainDailyTable={mainDailyTable}
                                selectedDate={selectedDate}
                                fromHour={settings?.fromHour}
                                toHour={settings?.toHour}
                            />
                        </div>
                    )}
                </>
            )}

            <SlidingPanel
                isOpen={isPanelOpen}
                onClose={() => setIsPanelOpen(false)}
                title={
                    panelMode === "comments" && commentPanelData
                        ? `הודעות ל${commentPanelData.teacherName} וממלאי המקום`
                        : `הנחיות של ${teacher?.name || ""} לממלא המקום`
                }
                subtitle={null}
            >
                {panelMode === "comments" && commentPanelData ? (
                    <TeacherCommentsPanelContent
                        data={commentPanelData}
                        selectedDate={selectedDate}
                        onUpdate={(hour, comment) => {
                            setMainDailyTable((prev: any) => {
                                const updated = { ...prev };
                                const { columnId } = commentPanelData;
                                if (updated[selectedDate]?.[columnId]) {
                                    updated[selectedDate] = { ...updated[selectedDate] };
                                    updated[selectedDate][columnId] = { ...updated[selectedDate][columnId] };
                                    const cell = updated[selectedDate][columnId][hour];
                                    if (cell) {
                                        updated[selectedDate][columnId][hour] = { ...cell, comment };
                                    }
                                }
                                return updated;
                            });
                            // Keep commentPanelData in sync so re-opens show updated comments
                            setCommentPanelData((prev) =>
                                prev ? {
                                    ...prev,
                                    columnCells: {
                                        ...prev.columnCells,
                                        [hour]: { ...prev.columnCells[hour], comment },
                                    },
                                } : prev
                            );
                        }}
                    />
                ) : teacher ? (
                    <TeacherDailyChangesTable
                        teacher={teacher}
                        selectedDate={selectedDate}
                        isInsidePanel
                        fromHour={settings?.fromHour}
                        toHour={settings?.toHour}
                        portalType={PortalType.Manager}
                    />
                ) : null}
            </SlidingPanel>
        </section>
    );
};

const DailySchedulePage: NextPage = () => {
    return (
        <TeacherTableProvider>
            <DailyScheduleContent />
        </TeacherTableProvider>
    );
};

export default DailySchedulePage;
