import { TeacherScheduleType } from "@/models/types/portalSchedule";
import { TeacherType } from "@/models/types/teachers";

// Decide what placeholder to show inside the input
export const getInstructionPlaceholder = (row?: TeacherScheduleType, teacher?: TeacherType): { text: string; color?: string } => {

    // Safety Check
    if (!row || !teacher) {
        return { text: "" };
    }

    // If it's an activity lesson
    if (row.subject?.activity) {
        return { text: "" };
    }

    // isRegular is a very missleading name. It means that there is no change in the lesson.
    if (row.isRegular) {
        return { text: "" };
    }

    const isHistoryMock =
        teacher.id === "history-teacher" ||
        row.originalTeacher?.id === "history-teacher" ||
        row.subTeacher?.id === "history-teacher";

    // If I am the main teacher
    const isOriginalTeacher = isHistoryMock
        ? teacher.name === row.originalTeacher?.name
        : teacher.id === row.originalTeacher?.id;
    const subName = row.subTeacher?.name;
    if (isOriginalTeacher) {
        return {
            text: subName ? `הזינו חומר לימוד ל${subName}` : ""
        };
    }

    // If I am the substitute teacher
    const isSubTeacher = isHistoryMock
        ? teacher.name === row.subTeacher?.name
        : teacher.id === row.subTeacher?.id;
    const originalName = row.originalTeacher?.name;
    if (isSubTeacher) {
        return {
            text: originalName ? `לא התקבל חומר לימוד מ${originalName}` : "לא התקבל חומרי לימוד לשיעור זה"
        };
    }

    return { text: "חומר הלימוד" };
};
