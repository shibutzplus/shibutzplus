"use client";

import React, { useEffect } from "react";
import styles from "./PortalFullScreenLayout.module.css";
import Icons from "@/style/icons";
import CloseButton from "@/components/ui/buttons/CloseButton/CloseButton";

type FullScreenContainerProps = {
    children: React.ReactNode;
    onExit: () => void;
    onSwitch?: () => void;
    isSwitched?: boolean;
    isLoading?: boolean;
    topBarTitle?: React.ReactNode;
    topBarContent?: React.ReactNode;
    topBarRightContent?: React.ReactNode;
};

/**
 * This component acts as a shared wrapper for both:
 * 1. Public pages - Teacher portal - School schedule
 * 2. Private pages - Daily schedule - Manager view
 */
export default function FullScreenContainer({
    children,
    onExit,
    onSwitch,
    isSwitched = false,
    isLoading = false,
    topBarTitle,
    topBarContent,
    topBarRightContent,
}: FullScreenContainerProps) {
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
                onExit();
            }
        };

        window.addEventListener("keydown", handleKeyDown);
        return () => {
            window.removeEventListener("keydown", handleKeyDown);
        };
    }, [onExit]);

    const computedTitle = isSwitched
        ? "מעבר לתצוגה לפי מורים"
        : "מעבר לתצוגה לפי כיתות";

    if (topBarContent !== undefined) {
        return (
            <div className={styles.fullScreenWithBar}>
                <div className={styles.topBar}>
                    <div className={styles.topBarRight}>
                        {topBarTitle && (
                            <>
                                <button
                                    type="button"
                                    onClick={onExit}
                                    className={styles.topBarEyeBtn}
                                    title="יציאה מתצוגה מקדימה"
                                    aria-label="יציאה מתצוגה מקדימה"
                                >
                                    <Icons.arrowRight size={24} aria-hidden="true" />
                                </button>
                                <h3 className={styles.topBarTitle}>{topBarTitle}</h3>
                            </>
                        )}
                    </div>
                    <div className={styles.topBarCenter}>
                        {!isLoading && (
                            topBarRightContent ? (
                                topBarRightContent
                            ) : onSwitch ? (
                                <button
                                    className={styles.barSwitchBtn}
                                    onClick={onSwitch}
                                    title={computedTitle}
                                    aria-label={computedTitle}
                                >
                                    <span
                                        className={`${styles.switchIcon} ${
                                            isSwitched ? styles.switchIconFlipped : ""
                                        }`}
                                    >
                                        <Icons.switchBold size={22} />
                                    </span>
                                </button>
                            ) : null
                        )}
                        {topBarContent}
                    </div>
                    <div className={styles.topBarLeftAction}>
                        {!isLoading && (
                            <CloseButton
                                onClose={onExit}
                                size="lg"
                            />
                        )}
                    </div>
                </div>
                <div className={styles.barContent}>{children}</div>
            </div>
        );
    }

    return (
        <div
            style={{
                position: "fixed",
                top: 0,
                left: 0,
                width: "100%",
                height: "100dvh",
                overflow: "hidden",
                zIndex: 9999,
                backgroundColor: "var(--background-color)",
                paddingTop: "0.2vh",
            }}
        >
            {/* Exit full-screen button (floating top-left) */}
            {!isLoading && (
                <CloseButton
                    onClose={onExit}
                    dark
                    size="lg"
                    className={styles.fabClose}
                />
            )}

            {/* Switch view mode button (floating top-right) */}
            {!isLoading && onSwitch && (
                <button
                    className={styles.fabSwitch}
                    onClick={onSwitch}
                    title={computedTitle}
                    aria-label={computedTitle}
                >
                    <span
                        className={`${styles.switchIcon} ${
                            isSwitched ? styles.switchIconFlipped : ""
                        }`}
                        style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}
                    >
                        <Icons.switchBold style={{ width: "75%", height: "75%" }} />
                    </span>
                </button>
            )}

            {children}
        </div>
    );
}
