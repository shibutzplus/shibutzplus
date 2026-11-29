"use client";

import React, { useEffect, useState } from "react";
import styles from "./TeacherDailyChangesInstructionsCell.module.css";
import { TeacherScheduleType } from "@/models/types/portalSchedule";
import InputRichText from "@/components/ui/inputs/InputRichText/InputRichText";
import { getInstructionPlaceholder } from "@/utils/portal";
import { useTeacherTableContext } from "@/context/TeacherTableContext";
import { TeacherType } from "@/models/types/teachers";

type TeacherDailyChangesInstructionsCellProps = {
    row: TeacherScheduleType | undefined;
    teacher?: TeacherType;
    selectedDate: string;
};

type InstructionEntryProps = {
    entry: TeacherScheduleType;
    teacher?: TeacherType;
    selectedDate: string;
    hideButtons: boolean;
    minHeight?: number;
    filledLabel?: string;
};

const InstructionEntry: React.FC<InstructionEntryProps> = ({
    entry,
    teacher,
    selectedDate,
    hideButtons,
    minHeight = 60,
    filledLabel,
}) => {
    const { saveInstructions, isHistoryPage } = useTeacherTableContext();
    const [instructions, setInstructions] = useState<string>(entry.instructions || "");
    const [prevInstructions, setPrevInstructions] = useState<string>(entry.instructions || "");

    useEffect(() => {
        const nextVal = entry.instructions || "";
        setInstructions(nextVal);
        setPrevInstructions(nextVal);
    }, [entry.DBid, entry.instructions]);

    const handleChange = async (html: string) => {
        if (!selectedDate || isHistoryPage) return;
        const value = html.trim();
        if (value === prevInstructions) return;
        setPrevInstructions(value);
        saveInstructions(value, entry, selectedDate);
    };

    const placeholderInfo = getInstructionPlaceholder(entry, teacher);
    const hasContent = instructions !== "";

    const richText = (
        <InputRichText
            value={instructions}
            onChangeHTML={setInstructions}
            onBlurHTML={handleChange}
            placeholder={placeholderInfo.text}
            placeholderColor={placeholderInfo.color}
            minHeight={minHeight}
            maxLength={1500}
            readOnly={isHistoryPage}
            hideButtons={hideButtons}
        />
    );

    if (!filledLabel) {
        return richText;
    }

    return (
        <div className={styles.entryBlock}>
            {hasContent && (
                <div className={styles.chainLabel}>{filledLabel}</div>
            )}
            {richText}
        </div>
    );
};

const TeacherDailyChangesInstructionsCell: React.FC<TeacherDailyChangesInstructionsCellProps> = ({
    row,
    teacher,
    selectedDate,
}) => {
    const { isHistoryPage } = useTeacherTableContext();

    if (!row) return <div className={styles.emptyCell} />;

    const isTeacherOriginal = (r?: TeacherScheduleType) => {
        if (!r?.originalTeacher || !teacher) return false;
        const isHistoryMock =
            isHistoryPage ||
            teacher.id === "history-teacher" ||
            r.originalTeacher.id === "history-teacher";
        return isHistoryMock
            ? teacher.name === r.originalTeacher.name
            : teacher.id === r.originalTeacher.id;
    };

    const getReplacingRow = (r?: TeacherScheduleType) =>
        r?.originalTeacher && !isTeacherOriginal(r) ? r : undefined;

    const getReplacedRow = (r?: TeacherScheduleType) =>
        r?.originalTeacher && isTeacherOriginal(r) && r.subTeacher ? r : undefined;

    const replacingRow = getReplacingRow(row) || getReplacingRow(row.secondary);
    const replacedRow = getReplacedRow(row) || getReplacedRow(row.secondary);

    const singleRow = replacingRow || replacedRow || row;

    const isSingleSubstitute = !!(
        singleRow.originalTeacher &&
        !isTeacherOriginal(singleRow)
    );
    const hideSingleButtons = isHistoryPage || isSingleSubstitute || !!singleRow.isRegular;

    return (
        <div className={styles.cellContent}>
            {replacingRow && replacedRow ? (
                <div className={styles.chainContainer}>
                    <InstructionEntry
                        key={replacingRow.DBid}
                        entry={replacingRow}
                        teacher={teacher}
                        selectedDate={selectedDate}
                        hideButtons={true}
                        minHeight={28}
                        filledLabel={
                            replacingRow.originalTeacher?.name
                                ? `חומר לימוד מ${replacingRow.originalTeacher.name}:`
                                : undefined
                        }
                    />
                    <div className={styles.chainDivider} />
                    <InstructionEntry
                        key={replacedRow.DBid}
                        entry={replacedRow}
                        teacher={teacher}
                        selectedDate={selectedDate}
                        hideButtons={isHistoryPage}
                        minHeight={50}
                        filledLabel={
                            replacedRow.subTeacher?.name
                                ? `חומר לימוד ל${replacedRow.subTeacher.name}:`
                                : undefined
                        }
                    />
                </div>
            ) : (
                <InstructionEntry
                    key={singleRow.DBid}
                    entry={singleRow}
                    teacher={teacher}
                    selectedDate={selectedDate}
                    hideButtons={hideSingleButtons}
                    minHeight={60}
                />
            )}
        </div>
    );
};
export default TeacherDailyChangesInstructionsCell;
