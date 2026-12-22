import { describe, expect, it } from "vitest";
import {
    durationPartsToSeconds,
    EMPTY_DURATION_PARTS,
    isDurationPartsEmpty,
    secondsToDurationParts,
} from "./duration";

describe("durationPartsToSeconds", () => {
    it("converts hours, minutes, and seconds into total seconds", () => {
        expect(
            durationPartsToSeconds({ hours: "1", minutes: "15", seconds: "30" }),
        ).toBe(4530);
    });

    it("treats blank fields as zero", () => {
        expect(
            durationPartsToSeconds({ hours: "", minutes: "28", seconds: "30" }),
        ).toBe(1710);
        expect(
            durationPartsToSeconds({ hours: "1", minutes: "", seconds: "" }),
        ).toBe(3600);
        expect(
            durationPartsToSeconds({ hours: "", minutes: "", seconds: "45" }),
        ).toBe(45);
    });

    it("returns null when all fields are blank or zero", () => {
        expect(durationPartsToSeconds(EMPTY_DURATION_PARTS)).toBeNull();
        expect(
            durationPartsToSeconds({ hours: "0", minutes: "0", seconds: "0" }),
        ).toBeNull();
    });

    it("rejects negative, fractional, non-numeric, or out-of-range fields", () => {
        expect(
            durationPartsToSeconds({ hours: "-1", minutes: "10", seconds: "0" }),
        ).toBeNull();
        expect(
            durationPartsToSeconds({ hours: "", minutes: "28.5", seconds: "" }),
        ).toBeNull();
        expect(
            durationPartsToSeconds({ hours: "", minutes: "60", seconds: "0" }),
        ).toBeNull();
        expect(
            durationPartsToSeconds({ hours: "", minutes: "10", seconds: "60" }),
        ).toBeNull();
        expect(
            durationPartsToSeconds({ hours: "abc", minutes: "10", seconds: "0" }),
        ).toBeNull();
    });
});

describe("secondsToDurationParts", () => {
    it("splits seconds into hrs, min, sec strings", () => {
        expect(secondsToDurationParts(4530)).toEqual({
            hours: "1",
            minutes: "15",
            seconds: "30",
        });
        expect(secondsToDurationParts(1710)).toEqual({
            hours: "",
            minutes: "28",
            seconds: "30",
        });
        expect(secondsToDurationParts(3605)).toEqual({
            hours: "1",
            minutes: "0",
            seconds: "5",
        });
        expect(secondsToDurationParts(45)).toEqual({
            hours: "",
            minutes: "",
            seconds: "45",
        });
    });

    it("returns empty parts for null or non-positive values", () => {
        expect(secondsToDurationParts(null)).toEqual(EMPTY_DURATION_PARTS);
        expect(secondsToDurationParts(0)).toEqual(EMPTY_DURATION_PARTS);
        expect(secondsToDurationParts(-10)).toEqual(EMPTY_DURATION_PARTS);
    });
});

describe("isDurationPartsEmpty", () => {
    it("detects when all fields are blank", () => {
        expect(isDurationPartsEmpty(EMPTY_DURATION_PARTS)).toBe(true);
        expect(
            isDurationPartsEmpty({ hours: " ", minutes: "", seconds: "" }),
        ).toBe(true);
        expect(
            isDurationPartsEmpty({ hours: "", minutes: "0", seconds: "" }),
        ).toBe(false);
    });
});
