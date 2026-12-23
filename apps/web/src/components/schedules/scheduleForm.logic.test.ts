import { expect, it } from "vite-plus/test";

import { intervalField, intervalMinutesOf } from "./scheduleForm.logic";

it("shows an interval in its largest whole unit and saves it in minutes", () => {
  expect(intervalField("15")).toEqual({ amount: "15", unit: "minutes" });
  expect(intervalField("360")).toEqual({ amount: "6", unit: "hours" });
  expect(intervalField("2880")).toEqual({ amount: "2", unit: "days" });
  expect(intervalField("90")).toEqual({ amount: "90", unit: "minutes" });
  for (const minutes of ["", "15", "90", "360", "2880"]) {
    expect(intervalMinutesOf(intervalField(minutes))).toBe(minutes);
  }
  expect(intervalMinutesOf({ amount: "1.5", unit: "hours" })).toBe("90");
});
