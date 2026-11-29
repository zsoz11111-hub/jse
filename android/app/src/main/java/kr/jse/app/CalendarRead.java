package kr.jse.app;

import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.Context;
import android.database.Cursor;
import android.net.Uri;
import android.provider.CalendarContract;
import android.provider.CalendarContract.Calendars;
import android.provider.CalendarContract.Instances;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/**
 * 폰에 동기화된 구글 캘린더(xsox123@gmail.com)의 일정을 읽어 앱으로 넘깁니다.
 * 이 계정의 캘린더만 읽고, 앱이 만든 '가계부 일정'(계정 가계부 / LOCAL)과
 * 공휴일·생일 캘린더는 제외합니다. 읽기 전용이며 폰 캘린더는 건드리지 않습니다.
 */
final class CalendarRead {
    /** 가져올 계정입니다. 이 계정의 캘린더만 읽습니다. */
    static final String IMPORT_ACCOUNT = "xsox123@gmail.com";
    /** 앱이 만든 캘린더 계정 — 자기 일정이므로 절대 읽지 않습니다. */
    private static final String OWN_ACCOUNT = "가계부";
    /** 이름에 이 말이 들어간 캘린더는 가져오지 않습니다. */
    private static final String[] SKIP_NAMES = {"공휴일", "휴일", "holiday", "생일", "birthday"};

    private static final String CAL_SELECTION =
            Calendars.VISIBLE + "=1 AND (lower(" + Calendars.ACCOUNT_NAME + ")=? OR lower(" + Calendars.OWNER_ACCOUNT + ")=?)";
    private static final String[] CAL_ARGS = {IMPORT_ACCOUNT, IMPORT_ACCOUNT};
    private static final String[] CAL_PROJECTION = {
            Calendars._ID, Calendars.CALENDAR_DISPLAY_NAME, Calendars.ACCOUNT_NAME, Calendars.OWNER_ACCOUNT
    };

    private CalendarRead() {
    }

    /** 가져오기 대상 캘린더인지 확인합니다. 계정 비교는 대소문자를 구분하지 않습니다. */
    static boolean isTarget(String displayName, String account, String owner) {
        if (OWN_ACCOUNT.equalsIgnoreCase(nz(account)) || OWN_ACCOUNT.equalsIgnoreCase(nz(owner))) return false;
        boolean sameAccount = IMPORT_ACCOUNT.equalsIgnoreCase(nz(account)) || IMPORT_ACCOUNT.equalsIgnoreCase(nz(owner));
        if (!sameAccount) return false;
        String name = nz(displayName).toLowerCase(Locale.ROOT);
        for (String skip : SKIP_NAMES) {
            if (name.contains(skip)) return false;
        }
        return true;
    }

    private static String nz(String v) {
        return v == null ? "" : v.trim();
    }

    /** 읽을 캘린더 id -> {표시 이름, 계정} */
    private static Map<Long, String[]> targets(ContentResolver cr) {
        Map<Long, String[]> allowed = new HashMap<>();
        try (Cursor c = cr.query(Calendars.CONTENT_URI, CAL_PROJECTION, CAL_SELECTION, CAL_ARGS, null)) {
            while (c != null && c.moveToNext()) {
                long id = c.getLong(0);
                String name = c.isNull(1) ? "" : c.getString(1);
                String account = c.isNull(2) ? "" : c.getString(2);
                String owner = c.isNull(3) ? "" : c.getString(3);
                if (!isTarget(name, account, owner)) continue;
                allowed.put(id, new String[]{name, account.isEmpty() ? owner : account});
            }
        } catch (Exception ignored) {
        }
        return allowed;
    }

    /** 가져오는 캘린더 목록(설정 화면 표시용) */
    static String calendars(Context ctx) {
        JSONArray out = new JSONArray();
        for (Map.Entry<Long, String[]> e : targets(ctx.getContentResolver()).entrySet()) {
            try {
                JSONObject o = new JSONObject();
                o.put("id", e.getKey());
                o.put("name", e.getValue()[0]);
                o.put("account", e.getValue()[1]);
                out.put(o);
            } catch (Exception ignored) {
            }
        }
        return out.toString();
    }

    /**
     * 기간 안의 일정을 '발생(instance)' 단위로 읽습니다. 반복 일정은 Android 가 알아서 펼쳐 줍니다.
     *
     * @return [{uid, calendar, account, title, begin, end, allDay, location, memo, recurring}] (UTC 밀리초)
     */
    static String read(Context ctx, long from, long to) {
        JSONArray out = new JSONArray();
        try {
            ContentResolver cr = ctx.getContentResolver();
            Map<Long, String[]> allowed = targets(cr);
            if (allowed.isEmpty()) return "[]";

            StringBuilder ids = new StringBuilder();
            for (Long id : allowed.keySet()) {
                if (ids.length() > 0) ids.append(',');
                ids.append(id);
            }

            Uri.Builder b = Instances.CONTENT_URI.buildUpon();
            ContentUris.appendId(b, from);
            ContentUris.appendId(b, to);
            String[] proj = {
                    Instances.EVENT_ID, Instances.CALENDAR_ID, Instances.BEGIN, Instances.END,
                    Instances.TITLE, Instances.ALL_DAY, Instances.EVENT_LOCATION,
                    Instances.DESCRIPTION, Instances.RRULE, Instances.STATUS
            };
            String selection = Instances.CALENDAR_ID + " IN (" + ids + ")";
            try (Cursor c = cr.query(b.build(), proj, selection, null, null)) {
                while (c != null && c.moveToNext()) {
                    long eventId = c.getLong(0);
                    long calId = c.getLong(1);
                    long begin = c.getLong(2);
                    long end = c.getLong(3);
                    String[] meta = allowed.get(calId);
                    if (meta == null) continue;
                    if (c.getInt(9) == CalendarContract.Events.STATUS_CANCELED) continue; // 취소된 일정
                    boolean allDay = c.getInt(5) == 1;
                    if (end <= begin) end = begin + (allDay ? 86400000L : 3600000L);
                    JSONObject o = new JSONObject();
                    o.put("uid", calId + "-" + eventId + "-" + begin);   // 기기별 고유 키
                    o.put("calendar", meta[0].isEmpty() ? meta[1] : meta[0]);
                    o.put("account", meta[1]);
                    o.put("begin", begin);
                    o.put("end", end);
                    o.put("allDay", allDay);
                    o.put("title", c.isNull(4) ? "" : c.getString(4));
                    o.put("location", c.isNull(6) ? "" : c.getString(6));
                    o.put("memo", c.isNull(7) ? "" : c.getString(7));
                    o.put("recurring", !c.isNull(8));
                    out.put(o);
                }
            }
        } catch (Exception e) {
            return "[]";
        }
        return out.toString();
    }
}
