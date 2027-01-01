// Chép và chỉnh từ nha_de_xe/frontend/src/modules/cong-ra-vao/components/AnhCongRa.tsx, sửa ở web thì nhớ sửa ở đây.
import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, StyleSheet, Text, View } from 'react-native';
import { useAuth } from '@/shared/auth/AuthContext';
import { bo, chu, khoang, mau } from '@/shared/theme';

/** Ảnh camera cổng ra vừa chụp: chủ xe nhìn ảnh để biết có phải xe mình / người mình cho mượn không. */
export function AnhCongRa({ luotGuiId, coAnh }: { luotGuiId: number; coAnh: boolean }) {
  const { services } = useAuth();
  const [uri, setUri] = useState<string | null>(null);
  const [loi, setLoi] = useState(false);
  useEffect(() => {
    if (!coAnh) return;
    let huy = false;
    setUri(null); setLoi(false);
    services.congRaVao.layAnhCongRa(luotGuiId)
      .then((u) => { if (!huy) setUri(u); })
      .catch(() => { if (!huy) setLoi(true); });
    return () => { huy = true; };
  }, [services, luotGuiId, coAnh]);

  if (uri) return <Image source={{ uri }} style={s.anh} resizeMode="contain" accessibilityLabel="Xe đang ở cổng ra" />;
  return (
    <View style={[s.anh, s.trong, !coAnh && s.thap]}>
      {coAnh && !loi && <ActivityIndicator color={mau.chinh} />}
      <Text style={s.mo}>
        {!coAnh ? 'Không có ảnh: bảo vệ gõ tay biển số. Gọi người mượn xe nếu chưa chắc.'
          : loi ? 'Không tải được ảnh ở cổng ra.' : 'Đang tải ảnh ở cổng ra…'}
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  anh: { alignSelf: 'stretch', height: 220, borderRadius: bo.vua, backgroundColor: mau.the2 },
  trong: { alignItems: 'center', justifyContent: 'center', gap: khoang.s, padding: khoang.m },
  thap: { height: 72 },
  mo: { fontSize: chu.nho, color: mau.mo, textAlign: 'center' },
});
