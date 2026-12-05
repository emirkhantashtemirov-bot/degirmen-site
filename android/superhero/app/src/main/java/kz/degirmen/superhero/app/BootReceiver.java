package kz.degirmen.superhero.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

// После перезагрузки телефона и после обновления приложения снова включаем шагомер.
// На Xiaomi, Huawei, Oppo, Vivo это сработает, только если приложению разрешён «Автозапуск» (экран настройки - в приложении).
public class BootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent i) {
        if (TrackService.wanted(c)) TrackService.start(c);
    }
}
