package com.alamri.portal;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.JSObject;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * جسر بين طبقة الويب وحماية الشاشة الأصلية (FLAG_SECURE).
 * صامت تمامًا: لا رسائل ولا عناصر واجهة.
 */
@CapacitorPlugin(name = "ScreenProtection")
public class ScreenProtectionPlugin extends Plugin {

    @PluginMethod
    public void setEnabled(PluginCall call) {
        boolean value = Boolean.TRUE.equals(call.getBoolean("enabled", true));
        ScreenProtection.setEnabled(value);
        ScreenProtection.apply(getActivity(), value);
        call.resolve();
    }

    @PluginMethod
    public void isEnabled(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("enabled", ScreenProtection.isEnabled());
        call.resolve(ret);
    }
}
