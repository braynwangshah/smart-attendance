import test from "node:test";
import assert from "node:assert/strict";
import { attendanceStatus, haversineMeters, isValidCoordinates } from "../src/attendanceLogic.ts";

test("jarak Haversine menghasilkan kira-kira jarak yang benar",()=>{
  assert.ok(Math.abs(haversineMeters(0,0,0,1)-111195)<100);
});
test("status terlambat memperhitungkan toleransi",()=>{
  assert.equal(attendanceStatus("08:10","08:00",10),"on_time");
  assert.equal(attendanceStatus("08:11","08:00",10),"late");
});
test("validasi koordinat menolak nilai di luar rentang",()=>{
  assert.equal(isValidCoordinates(-8.65,115.21),true);
  assert.equal(isValidCoordinates(91,0),false);
});
