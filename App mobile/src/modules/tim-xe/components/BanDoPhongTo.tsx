// Chép và chỉnh từ nha_de_xe/frontend/src/modules/tim-xe/components/BanDoPhongTo.tsx, sửa ở web thì nhớ sửa ở đây.
import { useState, type ComponentProps } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Nut } from '@/shared/ui/ui';
import { chu, khoang } from '@/shared/theme';
import { KICH_THUOC_ANH } from '../soDoXeMay';
import { BanDoBai } from './BanDoBai';

type BanDoProps = ComponentProps<typeof BanDoBai>;
const MUC_TOI_DA = 4;

/** Bản đồ nhỏ trong thẻ, chạm vào thì mở toàn màn hình. Chỉ dùng cho bản đồ chỉ xem (không có onChamKhu). */
export function BanDoPhongTo({ tieuDe, ...banDo }: { tieuDe: string } & Omit<BanDoProps, 'onChamKhu' | 'children'>) {
  const [mo, setMo] = useState(false);
  return (
    <View style={{ gap: khoang.s }}>
      <Pressable accessibilityRole="imagebutton" accessibilityLabel={`${tieuDe}, chạm để phóng to bản đồ`} onPress={() => setMo(true)}>
        <BanDoBai {...banDo} />
      </Pressable>
      <Nut kieu="phu" nhan="Phóng to bản đồ" onPress={() => setMo(true)} />
      {mo && <LopPhongTo tieuDe={tieuDe} banDo={banDo} onDong={() => setMo(false)} />}
    </View>
  );
}

/** Toàn màn hình: nút − / +, vuốt để xem chỗ khác. Nút Đóng hoặc nút Back để đóng. */
function LopPhongTo({ tieuDe, banDo, onDong }: { tieuDe: string; banDo: BanDoProps; onDong: () => void }) {
  const { width, height } = useWindowDimensions();
  // Máy cầm dọc: vừa khít thì bản đồ chẳng to hơn trong thẻ, nên mở sẵn ở 200%
  const [zoom, setZoom] = useState(width < height ? 2 : 1);
  const rong = Math.min(width, ((height - 120) * KICH_THUOC_ANH.rong) / KICH_THUOC_ANH.cao) * zoom;
  return (
    <Modal visible animationType="fade" onRequestClose={onDong} statusBarTranslucent supportedOrientations={['portrait', 'landscape']}>
      <SafeAreaView style={s.lopPhu}>
        <View style={s.congCu}>
          <Text style={s.chu}>{tieuDe}</Text>
          <Nut kieu="phu" nhan="−" onPress={() => setZoom((z) => Math.max(1, z - 0.5))} tat={zoom <= 1} style={s.nutNho} />
          <Text style={s.chu}>{Math.round(zoom * 100)}%</Text>
          <Nut kieu="phu" nhan="+" onPress={() => setZoom((z) => Math.min(MUC_TOI_DA, z + 0.5))} tat={zoom >= MUC_TOI_DA} style={s.nutNho} />
          <Nut nhan="Đóng" onPress={onDong} />
        </View>
        <ScrollView horizontal contentContainerStyle={s.giua}>
          <ScrollView contentContainerStyle={s.giua}>
            <View style={{ width: rong }}><BanDoBai {...banDo} /></View>
          </ScrollView>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const s = StyleSheet.create({
  lopPhu: { flex: 1, backgroundColor: '#101820' },
  congCu: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: khoang.s, padding: khoang.m },
  chu: { color: '#ffffff', fontSize: chu.thuong, fontWeight: '700' },
  nutNho: { minWidth: 48 },
  giua: { flexGrow: 1, alignItems: 'center', justifyContent: 'center' },
});
