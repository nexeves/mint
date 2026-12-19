import { useAtom } from "jotai"
import { BankKind, SelectedBank, bankKindAtom, bankKindOf, selectedBankAccountAtom } from "./bankRecAtoms"
import { useCallback, useMemo } from "react"
import { useGetBankAccounts, useGetUnreconciledTransactions } from "./utils"
import { cn } from "@/lib/utils"
import { CreditCard, Landmark } from "lucide-react"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { H4 } from "@/components/ui/typography"
import { getTimeago } from "@/lib/date"
import ErrorBanner from "@/components/ui/error-banner"
import _ from "@/lib/translate"

/** The bank to select for a kind: the default one, else the first one */
const pickBank = (banks: SelectedBank[], kind: BankKind) => {
    const ofKind = banks.filter((bank) => bankKindOf(bank) === kind)
    return ofKind.find((bank) => bank.is_default) ?? ofKind[0]
}

const BankPicker = ({ className, size = 'base' }: { className?: string, size?: 'base' | 'sm' }) => {

    const [selectedBank, setSelectedBank] = useAtom(selectedBankAccountAtom)
    const [kind, setKind] = useAtom(bankKindAtom)

    const onLoadingSuccess = useCallback((data?: SelectedBank[]) => {
        if (!data || data.length === 0) return
        if (data.length === 1) {
            setSelectedBank(data[0])
            return
        }
        // Prefer the kind chosen last time; fall back to whatever kind exists
        const bank = pickBank(data, kind) ?? data.find((bank: SelectedBank) => bank.is_default)
        if (bank) {
            setSelectedBank(bank)
        }
    }, [setSelectedBank, kind])

    const { banks, isLoading, error } = useGetBankAccounts(onLoadingSuccess)
    const { mutate } = useGetUnreconciledTransactions()

    const counts = useMemo(() => ({
        bank: banks?.filter((bank) => bankKindOf(bank) === 'bank').length ?? 0,
        card: banks?.filter((bank) => bankKindOf(bank) === 'card').length ?? 0,
    }), [banks])

    // Only offer the choice when both kinds exist; otherwise list everything
    const hasBoth = counts.bank > 0 && counts.card > 0
    const activeKind: BankKind = hasBoth ? kind : (counts.card > 0 && counts.bank === 0 ? 'card' : 'bank')
    const visible = useMemo(() => hasBoth ? banks?.filter((bank) => bankKindOf(bank) === activeKind) : banks,
        [banks, hasBoth, activeKind])

    const onKindChange = (value: string) => {
        const next = value as BankKind
        setKind(next)
        if (selectedBank && bankKindOf(selectedBank) === next) return
        const bank = pickBank(banks ?? [], next)
        if (bank) {
            setSelectedBank(bank)
            mutate()
        }
    }

    if (isLoading) {
        return null
    }

    if (error) {
        return <ErrorBanner error={error} />
    }
    return (
        <div className={cn("flex flex-col gap-2 w-full", size === 'sm' ? 'gap-1.5' : '')}>
            {hasBoth && <Tabs value={activeKind} onValueChange={onKindChange}>
                <TabsList className={cn(size === 'sm' ? 'h-8' : '')}>
                    <TabsTrigger value="bank" className="gap-1.5 px-3">
                        <Landmark size={14} />
                        {_("Banks")}
                        <span className="text-xs text-muted-foreground">{counts.bank}</span>
                    </TabsTrigger>
                    <TabsTrigger value="card" className="gap-1.5 px-3">
                        <CreditCard size={14} />
                        {_("Credit Cards")}
                        <span className="text-xs text-muted-foreground">{counts.card}</span>
                    </TabsTrigger>
                </TabsList>
            </Tabs>}
            <div
                className={cn("flex gap-3 items-stretch w-full overflow-x-auto bank-picker-scrollbar pr-4",
                    (visible?.length ?? 0) > 4 ? 'pb-2' : '', className,
                )}
                style={{
                    scrollbarWidth: 'thin',
                    scrollbarColor: 'rgb(209 213 219) rgb(243 244 246)',
                }}
            >
                {
                    visible?.map((bank) => (
                        <BankPickerItem key={bank.name} bank={bank} size={size} />
                    ))
                }
            </div>
        </div>
    )
}

const BankPickerItem = ({ bank, size = 'base' }: { bank: SelectedBank, size?: 'base' | 'sm' }) => {

    const [selectedBank, setSelectedBank] = useAtom(selectedBankAccountAtom)

    const isSelected = selectedBank?.name === bank.name

    const { mutate } = useGetUnreconciledTransactions()

    const onSelect = () => {
        setSelectedBank(bank)
        mutate()
    }

    return <div
        role="button"
        title={`Select ${bank.account_name}`}
        onClick={onSelect}
        className={cn('rounded-md border-2 border-gray-200 min-w-80 relative p-2 bg-card overflow-hidden cursor-pointer',
            isSelected ? 'border-primary bg-primary-foreground' : 'hover:bg-gray-50',
            {
                "max-w-60 min-w-60": size === 'sm',
            }
        )}
    >
        {bank.logo ? <img
            src={`/assets/mint/mint/${bank.logo}`}
            alt={bank.bank || bank.name || ''}
            className={cn("max-w-24 object-left h-10 object-contain mb-1", {
                'h-6 max-w-18 mb-2': size === 'sm',
            })}
        /> : <div className={cn("rounded-md flex items-center h-10 gap-2", {
            "h-6 mb-2": size === 'sm',
        })}>
            {bank.is_credit_card ? <CreditCard size={size === 'sm' ? '16px' : '30px'} /> : <Landmark size={size === 'sm' ? '16px' : '30px'} />}
            <H4 className={cn("text-base mb-0", {
                'text-xs': size === 'sm',
            })}>{bank.bank}</H4>
        </div>}

        <div className="flex flex-col gap-0.5">
            <span className={cn("tracking-tight font-medium", {
                'text-xs': size === 'sm',
            })}>{bank.account_name}</span>
            <span title={_("GL Account")} className={cn("text-ellipsis line-clamp-1", size === 'sm' ? 'text-xs' : "text-sm")}>{bank.account}</span>
            {bank.last_integration_date && size !== 'sm' && <span className="text-xs text-muted-foreground">{_("Last Synced Transaction")}: {getTimeago(bank.last_integration_date)}</span>}
        </div>

        <div className={cn("absolute -top-1 right-0", {
            "-top-1.5": size === 'sm',
        })}>
            {bank.account_type && <span className={cn("uppercase rounded-bl-sm text-xs tracking-tight font-semibold py-1 px-1.5",
                isSelected ? 'bg-primary text-primary-foreground' : 'bg-gray-200 text-secondary-foreground/70',
                {
                    'text-[10px]': size === 'sm',
                }
            )}>
                {bank.account_type?.slice(0, 24)}
            </span>}
        </div>

    </div >
}

export default BankPicker