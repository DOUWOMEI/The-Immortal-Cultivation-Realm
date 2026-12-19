#pragma once
#include "CoreMinimal.h"

#include "Engine/DataTable.h"
#include "XiuXianStorageBagRow.generated.h"
// Source/XiuXian/Data/XiuXianStorageBagRow.h  (DataTable DT_StorageBags)
USTRUCT(BlueprintType)
struct XIUXIAN_API FStorageBagRow : public FTableRowBase
{
    GENERATED_BODY()

    UPROPERTY(EditAnywhere, BlueprintReadOnly) int32 Grade = 0;            // 0 Mortal Cloth, 1 Low Grade ... 5 Immortal Grade
    UPROPERTY(EditAnywhere, BlueprintReadOnly) int32 Capacity = 20;
    UPROPERTY(EditAnywhere, BlueprintReadOnly) int32 DefenseThreshold = 100;
    UPROPERTY(EditAnywhere, BlueprintReadOnly) float Stability = 1.f;
};
