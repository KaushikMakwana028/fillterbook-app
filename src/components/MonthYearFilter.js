import React, { useMemo, useState } from 'react';
import {
    Modal,
    StyleSheet,
    Text,
    TouchableOpacity,
    TouchableWithoutFeedback,
    View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme/colors';
import { fonts } from '../theme/typography';

const MONTHS = [
    { value: '1', short: 'Jan', full: 'January' },
    { value: '2', short: 'Feb', full: 'February' },
    { value: '3', short: 'Mar', full: 'March' },
    { value: '4', short: 'Apr', full: 'April' },
    { value: '5', short: 'May', full: 'May' },
    { value: '6', short: 'Jun', full: 'June' },
    { value: '7', short: 'Jul', full: 'July' },
    { value: '8', short: 'Aug', full: 'August' },
    { value: '9', short: 'Sep', full: 'September' },
    { value: '10', short: 'Oct', full: 'October' },
    { value: '11', short: 'Nov', full: 'November' },
    { value: '12', short: 'Dec', full: 'December' },
];

export default function MonthYearFilter({ month = 'all', year = 'all', onChange }) {
    const [picker, setPicker] = useState(null); // 'month' | 'year' | null

    const years = useMemo(() => {
        const current = new Date().getFullYear();
        return [
            String(current - 1),
            String(current),
            String(current + 1),
            String(current + 2),
        ];
    }, []);

    const activeMonthObj = MONTHS.find((m) => m.value === String(month));
    const monthLabel = activeMonthObj ? activeMonthObj.short : 'All';
    const yearLabel = year && year !== 'all' ? String(year) : 'Year';
    const hasFilter = (month && month !== 'all') || (year && year !== 'all');

    const handleSelectMonth = (nextMonth) => {
        setPicker(null);
        if (onChange) onChange({ month: nextMonth, year });
    };

    const handleSelectYear = (nextYear) => {
        setPicker(null);
        if (onChange) onChange({ month, year: nextYear });
    };

    const handleReset = () => {
        setPicker(null);
        if (onChange) onChange({ month: 'all', year: 'all' });
    };

    return (
        <>
            <View style={styles.pillRow}>
                <TouchableOpacity
                    activeOpacity={0.8}
                    style={[styles.glassPill, month !== 'all' && styles.glassPillActive]}
                    onPress={() => setPicker('month')}
                >
                    <Ionicons
                        name="calendar-outline"
                        size={13}
                        color={month !== 'all' ? colors.primaryDark : colors.white}
                    />
                    <Text style={[styles.pillText, month !== 'all' && styles.pillTextActive]}>
                        {monthLabel}
                    </Text>
                    <Ionicons
                        name="chevron-down"
                        size={13}
                        color={month !== 'all' ? colors.primaryDark : 'rgba(255,255,255,0.85)'}
                    />
                </TouchableOpacity>

                <TouchableOpacity
                    activeOpacity={0.8}
                    style={[styles.glassPill, year !== 'all' && styles.glassPillActive]}
                    onPress={() => setPicker('year')}
                >
                    <Text style={[styles.pillText, year !== 'all' && styles.pillTextActive]}>
                        {yearLabel}
                    </Text>
                    <Ionicons
                        name="chevron-down"
                        size={13}
                        color={year !== 'all' ? colors.primaryDark : 'rgba(255,255,255,0.85)'}
                    />
                </TouchableOpacity>
            </View>

            <Modal
                visible={picker !== null}
                transparent
                animationType="fade"
                onRequestClose={() => setPicker(null)}
            >
                <TouchableWithoutFeedback onPress={() => setPicker(null)}>
                    <View style={styles.backdrop}>
                        <TouchableWithoutFeedback>
                            <View style={styles.sheet}>
                                <View style={styles.sheetHeader}>
                                    <View style={styles.sheetTitleWrap}>
                                        <View style={styles.sheetIcon}>
                                            <Ionicons name="calendar-outline" size={18} color={colors.primary} />
                                        </View>
                                        <Text style={styles.sheetTitle}>
                                            {picker === 'month' ? 'Filter by Month' : 'Filter by Year'}
                                        </Text>
                                    </View>
                                    {hasFilter ? (
                                        <TouchableOpacity onPress={handleReset}>
                                            <Text style={styles.resetText}>Reset All</Text>
                                        </TouchableOpacity>
                                    ) : null}
                                </View>

                                {picker === 'month' ? (
                                    <>
                                        <TouchableOpacity
                                            style={[styles.allOption, month === 'all' && styles.optionActive]}
                                            onPress={() => handleSelectMonth('all')}
                                        >
                                            <Text style={[styles.optionText, month === 'all' && styles.optionTextActive]}>
                                                All Months
                                            </Text>
                                        </TouchableOpacity>
                                        <View style={styles.grid}>
                                            {MONTHS.map((m) => {
                                                const active = String(month) === m.value;
                                                return (
                                                    <TouchableOpacity
                                                        key={m.value}
                                                        style={[styles.gridItem, active && styles.optionActive]}
                                                        onPress={() => handleSelectMonth(m.value)}
                                                    >
                                                        <Text style={[styles.optionText, active && styles.optionTextActive]}>
                                                            {m.short}
                                                        </Text>
                                                    </TouchableOpacity>
                                                );
                                            })}
                                        </View>
                                    </>
                                ) : (
                                    <>
                                        <TouchableOpacity
                                            style={[styles.allOption, year === 'all' && styles.optionActive]}
                                            onPress={() => handleSelectYear('all')}
                                        >
                                            <Text style={[styles.optionText, year === 'all' && styles.optionTextActive]}>
                                                All Years
                                            </Text>
                                        </TouchableOpacity>
                                        <View style={styles.yearGrid}>
                                            {years.map((y) => {
                                                const active = String(year) === y;
                                                return (
                                                    <TouchableOpacity
                                                        key={y}
                                                        style={[styles.yearItem, active && styles.optionActive]}
                                                        onPress={() => handleSelectYear(y)}
                                                    >
                                                        <Text style={[styles.optionText, active && styles.optionTextActive]}>
                                                            {y}
                                                        </Text>
                                                    </TouchableOpacity>
                                                );
                                            })}
                                        </View>
                                    </>
                                )}
                            </View>
                        </TouchableWithoutFeedback>
                    </View>
                </TouchableWithoutFeedback>
            </Modal>
        </>
    );
}

const styles = StyleSheet.create({
    pillRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    glassPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: 'rgba(255, 255, 255, 0.18)',
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.28)',
        paddingHorizontal: 10,
        paddingVertical: 7,
        borderRadius: 12,
    },
    glassPillActive: {
        backgroundColor: colors.white,
        borderColor: colors.white,
    },
    pillText: {
        color: colors.white,
        fontSize: 12,
        fontFamily: fonts.bold,
    },
    pillTextActive: {
        color: colors.primaryDark,
    },

    backdrop: {
        flex: 1,
        backgroundColor: 'rgba(15, 23, 42, 0.45)',
        justifyContent: 'center',
        paddingHorizontal: 20,
    },
    sheet: {
        backgroundColor: colors.white,
        borderRadius: 22,
        padding: 18,
    },
    sheetHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 14,
        paddingBottom: 12,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
    },
    sheetTitleWrap: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    sheetIcon: {
        width: 34,
        height: 34,
        borderRadius: 10,
        backgroundColor: '#EFF6FF',
        alignItems: 'center',
        justifyContent: 'center',
    },
    sheetTitle: { fontSize: 16, fontFamily: fonts.bold, color: colors.text },
    resetText: { fontSize: 12, fontFamily: fonts.bold, color: colors.primary },

    allOption: {
        height: 44,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.inputBg,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 10,
    },
    grid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    gridItem: {
        width: '23%',
        flexGrow: 1,
        height: 44,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.inputBg,
        alignItems: 'center',
        justifyContent: 'center',
    },
    yearGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
    },
    yearItem: {
        width: '48%',
        flexGrow: 1,
        height: 46,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.inputBg,
        alignItems: 'center',
        justifyContent: 'center',
    },
    optionActive: {
        backgroundColor: colors.primary,
        borderColor: colors.primary,
    },
    optionText: {
        fontSize: 13,
        fontFamily: fonts.bold,
        color: colors.text,
    },
    optionTextActive: {
        color: colors.white,
    },
});
